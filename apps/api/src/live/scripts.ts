// Every change to a live auction runs as one Lua script, so Redis applies it atomically: two bids
// arriving together are ordered, and the second is judged against the price the first set. Time
// comes from Redis itself, so every API node agrees on when a lot closes.
//
// Key layout per auction (the braces keep an auction's keys in one cluster slot):
//   live:{a}          hash  phase, seq, lot fields, rules needed to judge a bid
//   live:{a}:teams    hash  p:<team> purse, s:<team> squad size, o:<team> overseas count
//   live:{a}:events   stream of everything that happened, for replay
//   live:{a}:req:<id> cached reply to a bid request, so a retried request is answered, not reapplied
//   live:deadlines    sorted set of auctions by when their open lot closes

const clock = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
`;

// KEYS: live, teams, request, events, deadlines
// ARGV: franchiseId, amount, auctionId, extendMs, placedBy
export const BID = `${clock}
local cached = redis.call('GET', KEYS[3])
if cached then return cached end

local s = redis.call('HMGET', KEYS[1], 'phase', 'playerId', 'price', 'leader', 'deadline', 'seq',
  'overseas', 'squadMax', 'overseasMax', 'increments')
local function reply(body)
  local encoded = cjson.encode(body)
  redis.call('SET', KEYS[3], encoded, 'EX', 120)
  return encoded
end
local function reject(code)
  return reply({ ok = false, code = code, price = tonumber(s[3]), seq = tonumber(s[6]) })
end

if s[1] ~= 'bidding' then return reject('not_open') end
if now >= tonumber(s[5]) then return reject('closed') end
local team = ARGV[1]
local amount = tonumber(ARGV[2])
if s[4] == team then return reject('already_leading') end

local price = tonumber(s[3])
local expected = price
if s[4] ~= '' then
  for _, band in ipairs(cjson.decode(s[10])) do
    if band.upTo == cjson.null or price < band.upTo then
      expected = price + band.step
      break
    end
  end
end
if amount ~= expected then return reject('stale_amount') end

local purse = redis.call('HGET', KEYS[2], 'p:' .. team)
if not purse then return reject('no_team') end
if tonumber(redis.call('HGET', KEYS[2], 's:' .. team) or '0') >= tonumber(s[8]) then
  return reject('squad_full')
end
if s[7] == '1' and tonumber(redis.call('HGET', KEYS[2], 'o:' .. team) or '0') >= tonumber(s[9]) then
  return reject('overseas_full')
end
if amount > tonumber(purse) then return reject('insufficient_purse') end

local seq = tonumber(s[6]) + 1
local deadline = math.max(tonumber(s[5]), now + tonumber(ARGV[4]))
redis.call('HSET', KEYS[1], 'price', amount, 'leader', team, 'seq', seq, 'deadline', deadline)
redis.call('ZADD', KEYS[5], deadline, ARGV[3])
redis.call('XADD', KEYS[4], 'MAXLEN', '~', 10000, '*', 'type', 'bid', 'seq', seq,
  'player', s[2], 'team', team, 'amount', amount, 'by', ARGV[5], 'at', now)
return reply({ ok = true, seq = seq, price = amount, leader = team, deadline = deadline,
  now = now, playerId = s[2] })
`;

// KEYS: live, events, deadlines
// ARGV: auctionId, lotJson, playerId, basePrice, overseas (1/0), openMs
export const OPEN = `${clock}
local s = redis.call('HMGET', KEYS[1], 'phase', 'seq')
if s[1] ~= 'idle' then return cjson.encode({ ok = false, phase = s[1] }) end
local seq = tonumber(s[2]) + 1
local deadline = now + tonumber(ARGV[6])
redis.call('HSET', KEYS[1], 'phase', 'bidding', 'seq', seq, 'lot', ARGV[2], 'playerId', ARGV[3],
  'base', ARGV[4], 'price', ARGV[4], 'leader', '', 'overseas', ARGV[5], 'deadline', deadline,
  'remaining', '')
redis.call('ZADD', KEYS[3], deadline, ARGV[1])
redis.call('XADD', KEYS[2], 'MAXLEN', '~', 10000, '*', 'type', 'open', 'seq', seq,
  'player', ARGV[3], 'at', now)
return cjson.encode({ ok = true, seq = seq })
`;

// Closes the open lot once its deadline has passed, or at once when forced by the auctioneer.
// Only one caller can win: the lot is gone for everyone after the first close.
// KEYS: live, teams, events, deadlines
// ARGV: auctionId, force (1/0), outcome ('' | 'unsold')
export const CLOSE = `${clock}
local s = redis.call('HMGET', KEYS[1], 'phase', 'playerId', 'price', 'leader', 'deadline', 'seq',
  'overseas', 'lot')
local open = s[1] == 'bidding' or (s[1] == 'paused' and ARGV[2] == '1')
if not open then return false end
if ARGV[2] ~= '1' and now < tonumber(s[5]) then return false end

local seq = tonumber(s[6]) + 1
local lot = cjson.decode(s[8])
local result
if s[4] ~= '' and ARGV[3] ~= 'unsold' then
  local team = s[4]
  local price = tonumber(s[3])
  redis.call('HINCRBY', KEYS[2], 'p:' .. team, -price)
  redis.call('HINCRBY', KEYS[2], 's:' .. team, 1)
  if s[7] == '1' then redis.call('HINCRBY', KEYS[2], 'o:' .. team, 1) end
  result = { type = 'sold', playerId = s[2], name = lot.name, imageUrl = lot.imageUrl,
    franchiseId = team, price = price, seq = seq }
else
  result = { type = 'unsold', playerId = s[2], name = lot.name, imageUrl = lot.imageUrl,
    franchiseId = cjson.null, price = cjson.null, seq = seq }
end

local encoded = cjson.encode(result)
redis.call('HSET', KEYS[1], 'phase', 'idle', 'seq', seq, 'lot', '', 'playerId', '', 'leader', '',
  'deadline', '', 'remaining', '', 'lastResult', encoded)
redis.call('ZREM', KEYS[4], ARGV[1])
redis.call('XADD', KEYS[3], 'MAXLEN', '~', 10000, '*', 'type', result.type, 'seq', seq,
  'player', s[2], 'team', s[4], 'amount', s[3], 'at', now)
return encoded
`;

// Pause freezes the clock with whatever time was left; resume restarts it, never with less than
// a few seconds so nobody is cut off the moment play resumes.
// KEYS: live, events, deadlines
// ARGV: auctionId, action ('pause' | 'resume')
export const PAUSE = `${clock}
local s = redis.call('HMGET', KEYS[1], 'phase', 'deadline', 'remaining', 'seq', 'playerId')
local seq = tonumber(s[4]) + 1
if ARGV[2] == 'pause' then
  if s[1] ~= 'bidding' then return false end
  local remaining = math.max(0, tonumber(s[2]) - now)
  redis.call('HSET', KEYS[1], 'phase', 'paused', 'remaining', remaining, 'deadline', '', 'seq', seq)
  redis.call('ZREM', KEYS[3], ARGV[1])
else
  if s[1] ~= 'paused' then return false end
  local deadline = now + math.max(5000, tonumber(s[3]))
  redis.call('HSET', KEYS[1], 'phase', 'bidding', 'deadline', deadline, 'remaining', '', 'seq', seq)
  redis.call('ZADD', KEYS[3], deadline, ARGV[1])
end
redis.call('XADD', KEYS[2], 'MAXLEN', '~', 10000, '*', 'type', ARGV[2], 'seq', seq,
  'player', s[5], 'at', now)
return seq
`;

// KEYS: live, events, deadlines ; ARGV: auctionId
export const END = `${clock}
local s = redis.call('HMGET', KEYS[1], 'phase', 'seq')
if s[1] ~= 'idle' then return false end
local seq = tonumber(s[2]) + 1
redis.call('HSET', KEYS[1], 'phase', 'ended', 'seq', seq)
redis.call('ZREM', KEYS[3], ARGV[1])
redis.call('XADD', KEYS[2], 'MAXLEN', '~', 10000, '*', 'type', 'end', 'seq', seq, 'at', now)
return seq
`;
