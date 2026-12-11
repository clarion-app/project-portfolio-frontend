import { createApi } from '@reduxjs/toolkit/query/react';
import { createBaseQuery } from '@clarion-app/frontend-base';
import { backend } from './config';
import type {
  AnalysisSettingsType,
  ChangeNoteListType,
  LocationRemovalType,
  ModelTestType,
  NodeSettingName,
  NodeSettingsType,
  ProjectListType,
  ScalarSettingName,
  ProjectType,
} from './types';

/** The server and model to save or test. */
export interface AnalysisChoice {
  server_id: string;
  model: string;
}

/** An allowed location to add; `confirm_whole_disk` only after the whole-disk warning. */
export interface AllowedLocationAdd {
  path: string;
  confirm_whole_disk?: boolean;
}

export const projectPortfolioApi = createApi({
  reducerPath: 'clarion-app-project-portfolio-api',
  baseQuery: createBaseQuery({ routePrefix: '/api/clarion-app/project-portfolio', backendConfig: backend }),
  tagTypes: ['Project', 'Settings', 'ModelTest', 'ChangeNote', 'NodeSettings'],
  endpoints: (builder) => ({
    listProjects: builder.query<ProjectListType, void>({
      query: () => 'projects',
      providesTags: ['Project'],
    }),
    getProject: builder.query<ProjectType, string>({
      query: (id) => `projects/${id}`,
      providesTags: ['Project'],
    }),
    listChangeNotes: builder.query<ChangeNoteListType, { id: string; before?: string | null }>({
      query: ({ id, before }) => ({ url: `projects/${id}/change-notes`, params: before ? { before } : undefined }),
      providesTags: ['ChangeNote'],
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
    setPulling: builder.mutation<ProjectType, { id: string; enabled: boolean }>({
      query: ({ id, enabled }) => ({ url: `projects/${id}/pulling`, method: 'PUT', body: { enabled } }),
      invalidatesTags: ['Project'],
    }),
    pullNow: builder.mutation<ProjectType, string>({
      query: (id) => ({ url: `projects/${id}/pull`, method: 'POST' }),
      invalidatesTags: ['Project'],
    }),
    removeProject: builder.mutation<null, string>({
      query: (id) => ({ url: `projects/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Project', 'ChangeNote'],
    }),
    moveProject: builder.mutation<ProjectType, { id: string; path: string }>({
      query: ({ id, path }) => ({ url: `projects/${id}/move`, method: 'POST', body: { path } }),
      invalidatesTags: ['Project', 'ChangeNote'],
    }),
    getAnalysisSettings: builder.query<AnalysisSettingsType, void>({
      query: () => 'settings/analysis-model',
      providesTags: ['Settings'],
    }),
    saveAnalysisModel: builder.mutation<AnalysisSettingsType, AnalysisChoice>({
      query: (body) => ({ url: 'settings/analysis-model', method: 'PUT', body }),
      // Saving changes why projects are pending.
      invalidatesTags: ['Settings', 'Project'],
    }),
    clearAnalysisModel: builder.mutation<AnalysisSettingsType, void>({
      query: () => ({ url: 'settings/analysis-model', method: 'DELETE' }),
      invalidatesTags: ['Settings', 'Project'],
    }),
    testAnalysisModel: builder.mutation<ModelTestType, AnalysisChoice>({
      query: (body) => ({ url: 'settings/analysis-model/test', method: 'POST', body }),
      invalidatesTags: ['ModelTest'],
    }),
    getModelTest: builder.query<ModelTestType | null, void>({
      query: () => 'settings/analysis-model/test',
      providesTags: ['ModelTest'],
    }),
    getNodeSettings: builder.query<NodeSettingsType, void>({
      query: () => 'settings/node',
      providesTags: ['NodeSettings'],
    }),
    saveNodeSetting: builder.mutation<NodeSettingsType, { setting: ScalarSettingName; value: boolean | number | string }>({
      query: ({ setting, value }) => ({ url: `settings/node/${setting}`, method: 'PUT', body: { value } }),
      // Pull state, pending reasons and the analysis section's limits depend on these values.
      invalidatesTags: ['NodeSettings', 'Project', 'Settings'],
    }),
    resetNodeSetting: builder.mutation<NodeSettingsType, NodeSettingName>({
      query: (setting) => ({ url: `settings/node/${setting}`, method: 'DELETE' }),
      invalidatesTags: ['NodeSettings', 'Project', 'Settings'],
    }),
    addAllowedLocation: builder.mutation<NodeSettingsType, AllowedLocationAdd>({
      query: (body) => ({ url: 'settings/node/allowed-locations', method: 'POST', body }),
      // Whether projects can be added depends on the list.
      invalidatesTags: ['NodeSettings', 'Project'],
    }),
    getLocationRemoval: builder.query<LocationRemovalType, string>({
      query: (key) => `settings/node/allowed-locations/${key}/removal`,
      // The count is asked anew before every removal, never taken from a cache.
      keepUnusedDataFor: 0,
      forceRefetch: () => true,
    }),
    removeAllowedLocation: builder.mutation<NodeSettingsType, string>({
      query: (key) => ({ url: `settings/node/allowed-locations/${key}`, method: 'DELETE' }),
      invalidatesTags: ['NodeSettings', 'Project'],
    }),
  }),
});

export const {
  useListProjectsQuery,
  useGetProjectQuery,
  useListChangeNotesQuery,
  useLazyListChangeNotesQuery,
  useAddProjectMutation,
  useRenameProjectMutation,
  useCheckProjectMutation,
  usePauseProjectMutation,
  useResumeProjectMutation,
  useSetPullingMutation,
  usePullNowMutation,
  useRemoveProjectMutation,
  useMoveProjectMutation,
  useGetAnalysisSettingsQuery,
  useSaveAnalysisModelMutation,
  useClearAnalysisModelMutation,
  useTestAnalysisModelMutation,
  useGetModelTestQuery,
  useGetNodeSettingsQuery,
  useSaveNodeSettingMutation,
  useResetNodeSettingMutation,
  useAddAllowedLocationMutation,
  useLazyGetLocationRemovalQuery,
  useRemoveAllowedLocationMutation,
} = projectPortfolioApi;
