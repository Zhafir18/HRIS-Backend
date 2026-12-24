import { ValidateIf } from 'class-validator';

/** The field may be left out. Unlike IsOptional, this does not let null through. */
export const MayBeLeftOut = () => ValidateIf((_, value) => value !== undefined);
