import { assetExportHandlers } from './asset-exports';
import { assetProcessHandlers } from './asset-processes';
import { assetRegisterHandlers } from './asset-register';

/** The register of assets, the work on them, the checks, disposals and files. */
export const assetHandlers = [
  ...assetRegisterHandlers,
  ...assetProcessHandlers,
  ...assetExportHandlers,
];
