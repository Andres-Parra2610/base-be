#!/bin/bash
# Generates a working CRUD vertical slice that follows ARCHITECTURE.md
# Usage: pnpm generate:module <module-name>   (kebab-case, singular: product, product-category)
set -e

if [ -z "$1" ]; then
  echo "Usage: $0 <module-name>"
  echo "Example: $0 product-category"
  exit 1
fi

NAME=$1
if ! [[ "$NAME" =~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ ]]; then
  echo "Module name must be kebab-case (e.g. product-category)"
  exit 1
fi

PASCAL=$(echo "$NAME" | awk -F'-' '{for(i=1;i<=NF;i++) $i=toupper(substr($i,1,1)) substr($i,2)}1' OFS='')
SNAKE=$(echo "$NAME" | tr '-' '_')
DIR="src/modules/$NAME"

if [ -d "$DIR" ]; then
  echo "Module $DIR already exists"
  exit 1
fi

echo "Generating module $NAME ($PASCAL) in $DIR"
mkdir -p "$DIR/domain/repositories" "$DIR/application" \
  "$DIR/infrastructure/http/dto" "$DIR/infrastructure/persistence/repositories"

# ---------------------------------------------------------------- domain
cat > "$DIR/domain/$NAME.model.ts" <<EOL
import { BaseModel, BaseModelParams } from '@/src/shared/domain/base.model';
import { DomainError } from '@/src/shared/domain/domain.error';

export interface ${PASCAL}ModelParams extends BaseModelParams {
  name: string;
}

export class ${PASCAL}Model extends BaseModel<${PASCAL}ModelParams> {
  name: string;

  constructor(params: ${PASCAL}ModelParams) {
    super(params);
    // Business rules live here
    if (!params.name.trim()) throw new DomainError('El nombre es obligatorio');
    this.name = params.name;
  }
}
EOL

cat > "$DIR/domain/repositories/$NAME.repository.ts" <<EOL
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { ${PASCAL}Model } from '../$NAME.model';

// Port: an abstract class (not an interface) so it doubles as the Nest DI token
export abstract class ${PASCAL}Repository {
  abstract create(entity: ${PASCAL}Model): Promise<${PASCAL}Model>;
  abstract update(entity: ${PASCAL}Model): Promise<${PASCAL}Model>;
  /** Soft delete */
  abstract delete(id: string): Promise<void>;
  abstract findById(id: string): Promise<${PASCAL}Model | null>;
  abstract findAll(query: PageQuery): Promise<Page<${PASCAL}Model>>;
}
EOL

# ----------------------------------------------------------- application
cat > "$DIR/application/create-$NAME.use-case.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { generateUuidV4 } from '@/src/shared/utils/generate-uuid';
import { ${PASCAL}Model } from '../domain/$NAME.model';
import { ${PASCAL}Repository } from '../domain/repositories/$NAME.repository';

export interface Create${PASCAL}Input {
  name: string;
}

@Injectable()
export class Create${PASCAL}UseCase {
  constructor(private readonly repository: ${PASCAL}Repository) {}

  execute(input: Create${PASCAL}Input): Promise<${PASCAL}Model> {
    return this.repository.create(new ${PASCAL}Model({ id: generateUuidV4(), ...input }));
  }
}
EOL

cat > "$DIR/application/find-$NAME-by-id.use-case.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { NotFoundError } from '@/src/shared/application/errors';
import { ${PASCAL}Model } from '../domain/$NAME.model';
import { ${PASCAL}Repository } from '../domain/repositories/$NAME.repository';

@Injectable()
export class Find${PASCAL}ByIdUseCase {
  constructor(private readonly repository: ${PASCAL}Repository) {}

  async execute(id: string): Promise<${PASCAL}Model> {
    const entity = await this.repository.findById(id);
    if (!entity) throw new NotFoundError('${PASCAL} no encontrado');
    return entity;
  }
}
EOL

cat > "$DIR/application/find-all-$NAME.use-case.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { ${PASCAL}Model } from '../domain/$NAME.model';
import { ${PASCAL}Repository } from '../domain/repositories/$NAME.repository';

@Injectable()
export class FindAll${PASCAL}UseCase {
  constructor(private readonly repository: ${PASCAL}Repository) {}

  execute(query: PageQuery): Promise<Page<${PASCAL}Model>> {
    return this.repository.findAll(query);
  }
}
EOL

cat > "$DIR/application/update-$NAME.use-case.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { ${PASCAL}Model } from '../domain/$NAME.model';
import { ${PASCAL}Repository } from '../domain/repositories/$NAME.repository';
import { Create${PASCAL}Input } from './create-$NAME.use-case';
import { Find${PASCAL}ByIdUseCase } from './find-$NAME-by-id.use-case';

export type Update${PASCAL}Input = Partial<Create${PASCAL}Input>;

@Injectable()
export class Update${PASCAL}UseCase {
  constructor(
    private readonly repository: ${PASCAL}Repository,
    private readonly findById: Find${PASCAL}ByIdUseCase,
  ) {}

  async execute(id: string, input: Update${PASCAL}Input): Promise<${PASCAL}Model> {
    const entity = await this.findById.execute(id);
    return this.repository.update(entity.cloneWith(input));
  }
}
EOL

cat > "$DIR/application/delete-$NAME.use-case.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { ${PASCAL}Repository } from '../domain/repositories/$NAME.repository';
import { Find${PASCAL}ByIdUseCase } from './find-$NAME-by-id.use-case';

@Injectable()
export class Delete${PASCAL}UseCase {
  constructor(
    private readonly repository: ${PASCAL}Repository,
    private readonly findById: Find${PASCAL}ByIdUseCase,
  ) {}

  async execute(id: string): Promise<void> {
    await this.findById.execute(id); // throws NotFoundError
    await this.repository.delete(id);
  }
}
EOL

# -------------------------------------------------------- infrastructure
cat > "$DIR/infrastructure/persistence/$NAME.entity.ts" <<EOL
import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@/src/shared/infrastructure/database/base.entity';

@Entity({ name: '${SNAKE}' })
export class ${PASCAL}Entity extends BaseEntity {
  @Column()
  name: string;
}
EOL

cat > "$DIR/infrastructure/persistence/repositories/typeorm-$NAME.repository.ts" <<EOL
import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Page, PageQuery } from '@/src/shared/domain/pagination';
import { DbTransactionContext } from '@/src/shared/infrastructure/transactions/transaction-context';
import { TypeOrmQueryHelper } from '@/src/shared/infrastructure/database/typeorm-query.helper';
import { ${PASCAL}Model } from '../../../domain/$NAME.model';
import { ${PASCAL}Repository } from '../../../domain/repositories/$NAME.repository';
import { ${PASCAL}Entity } from '../$NAME.entity';

const ALLOWED_FILTERS = ['name'];
const ALLOWED_SORT = ['createdAt', 'name'];

@Injectable()
export class TypeOrm${PASCAL}Repository implements ${PASCAL}Repository {
  constructor(private readonly transactionContext: DbTransactionContext) {}

  // Resolved per call so queries join the active @Transactional transaction, if any
  private get repository(): Repository<${PASCAL}Entity> {
    return this.transactionContext.getEntityManager().getRepository(${PASCAL}Entity);
  }

  async create(entity: ${PASCAL}Model): Promise<${PASCAL}Model> {
    return this.toDomain(await this.repository.save(this.toEntity(entity)));
  }

  async update(entity: ${PASCAL}Model): Promise<${PASCAL}Model> {
    return this.toDomain(await this.repository.save(this.toEntity(entity)));
  }

  async delete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  async findById(id: string): Promise<${PASCAL}Model | null> {
    const entity = await this.repository.findOne({ where: { id } });
    return entity && this.toDomain(entity);
  }

  async findAll(query: PageQuery): Promise<Page<${PASCAL}Model>> {
    const queryBuilder = TypeOrmQueryHelper.applyRequest(
      this.repository.createQueryBuilder('${SNAKE}'),
      query,
      ALLOWED_FILTERS,
      ALLOWED_SORT,
    );
    const [entities, total] = await queryBuilder.getManyAndCount();
    return {
      data: entities.map((entity) => this.toDomain(entity)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private toDomain(entity: ${PASCAL}Entity): ${PASCAL}Model {
    return new ${PASCAL}Model({ ...entity });
  }

  private toEntity(model: ${PASCAL}Model): ${PASCAL}Entity {
    return Object.assign(new ${PASCAL}Entity(), model);
  }
}
EOL

cat > "$DIR/infrastructure/http/dto/create-$NAME.dto.ts" <<EOL
import { IsNotEmpty, IsString } from 'class-validator';
import { Create${PASCAL}Input } from '../../../application/create-$NAME.use-case';

export class Create${PASCAL}Dto implements Create${PASCAL}Input {
  @IsString()
  @IsNotEmpty()
  name: string;
}
EOL

cat > "$DIR/infrastructure/http/dto/update-$NAME.dto.ts" <<EOL
import { PartialType } from '@nestjs/mapped-types';
import { Create${PASCAL}Dto } from './create-$NAME.dto';

export class Update${PASCAL}Dto extends PartialType(Create${PASCAL}Dto) {}
EOL

cat > "$DIR/infrastructure/http/$NAME.controller.ts" <<EOL
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { QueryDto } from '@/src/shared/infrastructure/http/query.dto';
import { Create${PASCAL}UseCase } from '../../application/create-$NAME.use-case';
import { FindAll${PASCAL}UseCase } from '../../application/find-all-$NAME.use-case';
import { Find${PASCAL}ByIdUseCase } from '../../application/find-$NAME-by-id.use-case';
import { Update${PASCAL}UseCase } from '../../application/update-$NAME.use-case';
import { Delete${PASCAL}UseCase } from '../../application/delete-$NAME.use-case';
import { Create${PASCAL}Dto } from './dto/create-$NAME.dto';
import { Update${PASCAL}Dto } from './dto/update-$NAME.dto';

@Controller('$NAME')
export class ${PASCAL}Controller {
  constructor(
    private readonly create${PASCAL}: Create${PASCAL}UseCase,
    private readonly findAll${PASCAL}: FindAll${PASCAL}UseCase,
    private readonly find${PASCAL}ById: Find${PASCAL}ByIdUseCase,
    private readonly update${PASCAL}: Update${PASCAL}UseCase,
    private readonly delete${PASCAL}: Delete${PASCAL}UseCase,
  ) {}

  @Post()
  create(@Body() body: Create${PASCAL}Dto) {
    return this.create${PASCAL}.execute(body);
  }

  @Get()
  findAll(@Query() query: QueryDto) {
    return this.findAll${PASCAL}.execute(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.find${PASCAL}ById.execute(id);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: Update${PASCAL}Dto) {
    return this.update${PASCAL}.execute(id, body);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.delete${PASCAL}.execute(id);
  }
}
EOL

# ---------------------------------------------------------------- wiring
cat > "$DIR/$NAME.module.ts" <<EOL
import { Module } from '@nestjs/common';
import { ${PASCAL}Controller } from './infrastructure/http/$NAME.controller';
import { ${PASCAL}Repository } from './domain/repositories/$NAME.repository';
import { TypeOrm${PASCAL}Repository } from './infrastructure/persistence/repositories/typeorm-$NAME.repository';
import { Create${PASCAL}UseCase } from './application/create-$NAME.use-case';
import { FindAll${PASCAL}UseCase } from './application/find-all-$NAME.use-case';
import { Find${PASCAL}ByIdUseCase } from './application/find-$NAME-by-id.use-case';
import { Update${PASCAL}UseCase } from './application/update-$NAME.use-case';
import { Delete${PASCAL}UseCase } from './application/delete-$NAME.use-case';

@Module({
  controllers: [${PASCAL}Controller],
  providers: [
    // Repositories are private to this module: never exported
    { provide: ${PASCAL}Repository, useClass: TypeOrm${PASCAL}Repository },
    Create${PASCAL}UseCase,
    FindAll${PASCAL}UseCase,
    Find${PASCAL}ByIdUseCase,
    Update${PASCAL}UseCase,
    Delete${PASCAL}UseCase,
  ],
  // Public API: add here (and to index.ts) only the use cases other modules need
  exports: [],
})
export class ${PASCAL}Module {}
EOL

cat > "$DIR/index.ts" <<EOL
// Public API of the $NAME module. Other modules import ONLY from here.
export { ${PASCAL}Module } from './$NAME.module';
EOL

# Register the module in src/modules.ts (import + APP_MODULES entry)
node -e '
const fs = require("fs");
const [file, pascal, name] = process.argv.slice(1);
let source = fs.readFileSync(file, "utf8");
const importLine = `import { ${pascal}Module } from "./modules/${name}";\n`;
const lastImportEnd = source.indexOf("\n", source.lastIndexOf("import ")) + 1;
source = source.slice(0, lastImportEnd) + importLine + source.slice(lastImportEnd);
source = source.replace(/\n\];/, `\n  ${pascal}Module,\n];`);
fs.writeFileSync(file, source);
' src/modules.ts "$PASCAL" "$NAME"

pnpm exec prettier --write "$DIR" src/modules.ts > /dev/null
echo "Done: $DIR (registered in src/modules.ts)"
