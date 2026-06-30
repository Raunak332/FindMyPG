import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Route still requires valid internal key but skips identity header requirement. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
