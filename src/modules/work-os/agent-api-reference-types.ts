/** Shared types for the OpenAPI-derived Agent API endpoint reference. */

export type AgentApiReferenceMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type AgentApiReferenceField = {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  constraints?: string;
};

export type AgentApiReferenceParameter = {
  name: string;
  location: "path" | "query" | "header";
  required: boolean;
  type: string;
  description?: string;
  constraints?: string;
};

export type AgentApiReferenceResponse = {
  status: string;
  description: string;
  contentType?: string;
  fields: AgentApiReferenceField[];
};

export type AgentApiReferenceBody = {
  contentType: string;
  required: boolean;
  fields: AgentApiReferenceField[];
};

export type AgentApiOperationReference = {
  method: AgentApiReferenceMethod;
  path: string;
  operationId: string;
  summary: string;
  description: string;
  scope: string;
  requiredScopeAny: string[];
  auth: "bearer" | "public";
  parameters: AgentApiReferenceParameter[];
  requestBody?: AgentApiReferenceBody;
  responses: AgentApiReferenceResponse[];
  requestExample: string;
  successExample: string | null;
  successStatus: string | null;
  paginated: boolean;
  write: boolean;
  requiresIdempotency: boolean;
  preview: boolean;
  directWrite: boolean;
  confirmation: boolean;
};

export type AgentApiPreparedOperation = Omit<AgentApiOperationReference, "requestExample" | "successExample"> & {
  slug: string;
  anchor: string;
  purpose: string;
  note?: string;
  scopeLabel: string;
  requestExampleText: string;
  requestExampleHtml: string;
  successExampleText: string | null;
  successExampleHtml: string | null;
};

export type AgentApiPreparedSample = {
  id: string;
  label: string;
  language: string;
  hint: string;
  text: string;
  html: string;
};

export type AgentApiPreparedQuickstart = {
  endpoint: { method: "GET"; path: "/me" };
  samples: AgentApiPreparedSample[];
};
