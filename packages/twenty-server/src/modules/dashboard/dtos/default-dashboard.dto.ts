import { Field, ObjectType } from '@nestjs/graphql';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('DefaultDashboard')
export class DefaultDashboardDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => String, { nullable: true })
  title: string | null;

  @Field(() => UUIDScalarType)
  pageLayoutId: string;
}
