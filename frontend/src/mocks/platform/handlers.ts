import { institutionPart } from './institution-handlers';
import { billingPart } from './billing-handlers';
import { operationPart } from './operation-handlers';

/** The control plane of Zerosoft26. No address here leads to a record of a school. */
export const platformHandlers = [...institutionPart, ...billingPart, ...operationPart];
