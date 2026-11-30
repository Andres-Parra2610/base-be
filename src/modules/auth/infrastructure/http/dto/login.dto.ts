import { IsString, IsNotEmpty } from 'class-validator';
import { LoginInput } from '../../../application/login.use-case';

export class LoginDto implements LoginInput {
  @IsString()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}
