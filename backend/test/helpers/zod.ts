import { expect } from 'chai';
import { ZodError } from 'zod';

/** Runs `action`, expects a ZodError and returns its messages grouped by field. */
export function fieldErrors(action: () => unknown): Record<string, string[]> {
  try {
    action();
  } catch (error) {
    expect(error).to.be.instanceOf(ZodError);
    const result: Record<string, string[]> = {};
    for (const issue of (error as ZodError).issues) {
      const field = issue.path.join('.') || 'body';
      (result[field] ??= []).push(issue.message);
    }
    return result;
  }
  return expect.fail('expected a ZodError');
}
