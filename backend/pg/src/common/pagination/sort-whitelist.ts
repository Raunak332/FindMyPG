import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from '../error-codes';

export const PG_LIST_SORT: Readonly<Record<string, string>> = {
  'createdAt,desc': 'fp.created_at DESC',
  'createdAt,asc': 'fp.created_at ASC',
  'startingRent,asc': 'fp.starting_rent ASC NULLS LAST',
  'startingRent,desc': 'fp.starting_rent DESC NULLS LAST',
};

export const PG_LIST_SORT_DEFAULT = 'createdAt,desc';

export function resolveSortClause(
  sort: string | undefined,
  whitelist: Readonly<Record<string, string>>,
  defaultKey: string,
): string {
  const key = (sort ?? defaultKey).trim();
  const clause = whitelist[key];
  if (!clause) {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: `Invalid sort "${key}". Allowed: ${Object.keys(whitelist).join(', ')}`,
    });
  }
  return clause;
}
