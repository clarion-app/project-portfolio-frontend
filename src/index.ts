import { BackendType } from "@clarion-app/types";
import { createBackendConfig } from "@clarion-app/frontend-base";
import { projectPortfolioApi } from "./projectPortfolioApi";
import { Message } from "./Message";
import { Messages } from "./Messages";

const _config = createBackendConfig();
export const backend: BackendType = _config.backend;
export const updateFrontend: (config: BackendType) => void = _config.updateFrontend;

export {
    projectPortfolioApi,
    Message,
    Messages,
};
