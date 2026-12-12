import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

/** Reason an admin gives for an action; stored in the audit log. */
export class AdminNoteDto {
  @ApiProperty({ example: 'Investigation closed; identity confirmed', minLength: 5, maxLength: 1000 })
  @IsString() @Length(5, 1000)
  note!: string;
}
