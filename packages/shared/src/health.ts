import { z } from 'zod';

export const dependencyNames = ['postgres', 'redis'] as const;

export const dependencyHealthSchema = z.object({
  status: z.enum(['up', 'down']),
  latencyMs: z.number().int().nonnegative(),
});

export const readinessReportSchema = z.object({
  status: z.enum(['ok', 'unavailable']),
  checkedAt: z.iso.datetime(),
  dependencies: z.record(z.enum(dependencyNames), dependencyHealthSchema),
});

export const livenessReportSchema = z.object({
  status: z.literal('ok'),
  uptimeSeconds: z.number().int().nonnegative(),
});

export type DependencyName = (typeof dependencyNames)[number];
export type DependencyHealth = z.infer<typeof dependencyHealthSchema>;
export type ReadinessReport = z.infer<typeof readinessReportSchema>;
export type LivenessReport = z.infer<typeof livenessReportSchema>;
