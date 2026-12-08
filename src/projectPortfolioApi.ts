import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@clarion-app/frontend-base';
import { backend } from './config';
import type { ProjectListType, ProjectType } from './types';

export const projectPortfolioApi = createApi({
  reducerPath: 'clarion-app-project-portfolio-api',
  baseQuery: createBaseQuery({ routePrefix: '/api/clarion-app/project-portfolio', backendConfig: backend }),
  tagTypes: ['Project'],
  endpoints: (builder) => ({
    listProjects: builder.query<ProjectListType, void>({
      query: () => 'projects',
      providesTags: ['Project'],
    }),
    getProject: builder.query<ProjectType, string>({
      query: (id) => `projects/${id}`,
      providesTags: ['Project'],
    }),
    addProject: builder.mutation<ProjectType, { path: string }>({
      query: (body) => ({ url: 'projects', method: 'POST', body }),
      invalidatesTags: ['Project'],
    }),
    renameProject: builder.mutation<ProjectType, { id: string; name: string }>({
      query: ({ id, name }) => ({ url: `projects/${id}`, method: 'PATCH', body: { name } }),
      invalidatesTags: ['Project'],
    }),
    checkProject: builder.mutation<ProjectType, string>({
      query: (id) => ({ url: `projects/${id}/check`, method: 'POST' }),
      invalidatesTags: ['Project'],
    }),
    pauseProject: builder.mutation<ProjectType, string>({
      query: (id) => ({ url: `projects/${id}/pause`, method: 'POST' }),
      invalidatesTags: ['Project'],
    }),
    resumeProject: builder.mutation<ProjectType, string>({
      query: (id) => ({ url: `projects/${id}/resume`, method: 'POST' }),
      invalidatesTags: ['Project'],
    }),
    removeProject: builder.mutation<null, string>({
      query: (id) => ({ url: `projects/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Project'],
    }),
    moveProject: builder.mutation<ProjectType, { id: string; path: string }>({
      query: ({ id, path }) => ({ url: `projects/${id}/move`, method: 'POST', body: { path } }),
      invalidatesTags: ['Project'],
    }),
  }),
});

export const {
  useListProjectsQuery,
  useGetProjectQuery,
  useAddProjectMutation,
  useRenameProjectMutation,
  useCheckProjectMutation,
  usePauseProjectMutation,
  useResumeProjectMutation,
  useRemoveProjectMutation,
  useMoveProjectMutation,
} = projectPortfolioApi;
