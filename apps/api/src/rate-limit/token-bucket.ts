// Token bucket, evaluated atomically inside Redis so every API node shares one budget per key.
// Redis's own clock is used, so nodes with skewed clocks still agree.
// KEYS[1] bucket; ARGV[1] capacity; ARGV[2] refill interval in ms per token; ARGV[3] cost
// Returns { allowed (0|1), tokens left, ms until enough tokens }
export const TOKEN_BUCKET_SCRIPT = `
local capacity = tonumber(ARGV[1])
local interval = tonumber(ARGV[2])
local cost = tonumber(ARGV[3])
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)

local state = redis.call('HMGET', KEYS[1], 'tokens', 'updated')
local tokens = tonumber(state[1]) or capacity
local updated = tonumber(state[2]) or now
tokens = math.min(capacity, tokens + math.max(0, now - updated) / interval)

local allowed = 0
local wait = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  wait = math.ceil((cost - tokens) * interval)
end

redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'updated', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity * interval))
return { allowed, math.floor(tokens), wait }
`;
