import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';

export function IsUniquePropertyInObject<T>(
  property: keyof T,
  validationOptions?: ValidationOptions,
) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isUniquePropertyInObject',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      constraints: [property],
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const relatedPropertyName = args.constraints[0] as string;
          const relatedValue = (args.object as Record<string, unknown>)[relatedPropertyName];
          return value !== relatedValue; // Retorna true si los valores son diferentes
        },
        defaultMessage(args: ValidationArguments) {
          const relatedPropertyName = args.constraints[0] as string;
          return `${args.property} must be diferent ${relatedPropertyName}`;
        },
      },
    });
  };
}
