import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@clarion-app/frontend-base';
import { backend } from './config';

export const projectPortfolioApi = createApi({
  reducerPath: 'clarion-app-project-portfolio-api',
  baseQuery: createBaseQuery({ routePrefix: '/api/clarion-app/project-portfolio', backendConfig: backend }),
  tagTypes: ['Project'],
  endpoints: (builder) => ({}),
});
