import { Transform, TransformFnParams, TransformOptions } from 'class-transformer';

export interface SanitizeStringOptions extends TransformOptions {
  toLowerCase?: boolean;
  trim?: boolean;
}

export function SanitizeString(options: SanitizeStringOptions = {}) {
  const { toLowerCase = true, trim = true } = options;

  return Transform(({ value }: TransformFnParams) => {
    const rawValue: unknown = value;
    if (typeof rawValue !== 'string') {
      return rawValue;
    }

    let result = rawValue;

    if (trim) {
      result = result.trim();
    }

    if (toLowerCase) {
      result = result.toLowerCase();
    }

    return result;
  }, options);
}
