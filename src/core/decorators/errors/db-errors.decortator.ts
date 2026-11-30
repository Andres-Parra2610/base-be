import { TypeOrmErrorMapper } from '@/src/shared/infrastructure/persistent/typeorm/errors/error-mappert';

export function HandleDbErrors() {
  return function (target: object, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value as (...args: unknown[]) => Promise<unknown>;

    descriptor.value = async function (this: unknown, ...args: unknown[]) {
      try {
        return await (originalMethod.apply(this, args) as Promise<unknown>);
      } catch (error) {
        TypeOrmErrorMapper.map(error);
      }
    };

    return descriptor;
  };
}
