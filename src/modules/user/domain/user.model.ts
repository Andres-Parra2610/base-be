import { BaseModel, BaseModelParams } from '@/src/shared/domain/base.model';
import { DomainError } from '@/src/shared/domain/domain.error';
import { validateRegex } from '@/src/shared/utils/regex/validate-regex';

export interface UserModelParams extends BaseModelParams {
  fullName: string;
  email: string;
  password?: string;
}

export class UserModel extends BaseModel<UserModelParams> {
  fullName: string;
  email: string;
  password?: string;

  constructor(params: UserModelParams) {
    super(params);

    this.validateEmail(params.email);
    this.validateFullName(params.fullName);

    this.fullName = params.fullName;
    this.email = params.email;
    this.password = params.password;
  }

  private validateEmail(email: string) {
    const errorMessage = validateRegex(email, 'email');
    if (errorMessage) throw new DomainError(errorMessage);
  }

  private validateFullName(fullName: string) {
    const errorMessage = validateRegex(fullName, 'fullName');
    if (errorMessage) throw new DomainError(errorMessage);
  }

  static validatePassword(password: string) {
    const isValid = password.length >= 6;
    if (!isValid) throw new DomainError('La contraseña debe tener al menos 6 caracteres');
  }
}
