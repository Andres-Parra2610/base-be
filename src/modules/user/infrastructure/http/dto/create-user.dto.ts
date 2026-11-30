import { IsString, Matches, MinLength } from 'class-validator';
import { fullNameRegex } from '@/src/shared/utils/regex/validators.regex';
import { CreateUserInput } from '../../../application/create-user.use-case';

export class CreateUserDto implements CreateUserInput {
  @IsString()
  @MinLength(3)
  @Matches(fullNameRegex)
  fullName: string;

  // Format is validated by the domain (UserModel)
  @IsString()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}
