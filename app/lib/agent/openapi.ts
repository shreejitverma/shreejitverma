// OpenAPI 3.1 description of the REST endpoints: profile search and the
// JSON Resume. Referenced from the RFC 9727 API catalog.

import { HEADLINE, SITE_URL } from '../profile';
import { AGENT_API_VERSION, AGENT_PATHS } from './constants';
import { SEARCH_KINDS } from './knowledge';
import { CATEGORIES, SIMULATIONS } from '../simulations/catalog';
import { AUTH_PATHS, SCOPE_DESCRIPTIONS, url } from '../auth/config';
import { opportunitySchema } from '../opportunities';
import * as z from 'zod/v4';

export function openApiDocument() {
  const hit = {
    type: 'object',
    required: ['kind', 'title', 'snippet', 'url', 'score'],
    properties: {
      kind: { type: 'string', enum: [...SEARCH_KINDS] },
      title: { type: 'string' },
      snippet: { type: 'string', description: 'The line of the source that best matches the query' },
      url: { type: 'string', format: 'uri', description: 'Where the fact is published' },
      score: { type: 'number', description: 'Relevance; higher is better' },
    },
  };
  return {
    openapi: '3.1.0',
    info: {
      title: `${HEADLINE.name} profile API`,
      version: AGENT_API_VERSION,
      description: `Read-only, unauthenticated access to the professional profile of ${HEADLINE.name}. For tool-calling agents, the same data is available over MCP at ${SITE_URL}${AGENT_PATHS.mcp}.`,
    },
    servers: [{ url: SITE_URL }],
    components: {
      securitySchemes: {
        agentAuth: {
          type: 'oauth2',
          description: `Agent access needs a person's approval. See ${url(AUTH_PATHS.authMd)} for authorization-code (MCP clients) and agentic-registration (autonomous agents) flows.`,
          flows: {
            authorizationCode: {
              authorizationUrl: url(AUTH_PATHS.authorize),
              tokenUrl: url(AUTH_PATHS.token),
              refreshUrl: url(AUTH_PATHS.token),
              scopes: SCOPE_DESCRIPTIONS,
            },
          },
        },
      },
    },
    paths: {
      [AGENT_PATHS.search]: {
        get: {
          operationId: 'searchProfile',
          summary: 'Keyword search across the profile',
          description: 'Ranks experience, projects, open-source knowledge bases, education, skills, awards, certifications, and articles against the query.',
          parameters: [
            { name: 'q', in: 'query', required: true, schema: { type: 'string', minLength: 1, maxLength: 200 }, example: 'market making C++' },
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 20, default: 5 } },
          ],
          responses: {
            '200': {
              description: 'Ranked results',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['query', 'results'],
                    properties: { query: { type: 'string' }, total: { type: 'integer' }, results: { type: 'array', items: hit } },
                  },
                },
              },
            },
            '400': { description: 'Missing or invalid query' },
          },
        },
      },
      [AGENT_PATHS.simulations]: {
        get: {
          operationId: 'listSimulations',
          summary: 'List the finance simulations',
          parameters: [
            { name: 'q', in: 'query', required: false, schema: { type: 'string', maxLength: 200 }, example: 'implied volatility' },
            { name: 'category', in: 'query', required: false, schema: { type: 'string', enum: Object.keys(CATEGORIES) } },
          ],
          responses: { '200': { description: 'Matching simulations, best match first', content: { 'application/json': { schema: { type: 'object', required: ['total', 'simulations'], properties: { total: { type: 'integer' }, simulations: { type: 'array', items: { type: 'object' } } } } } } }, '400': { description: 'Unknown category' } },
        },
      },
      [`${AGENT_PATHS.simulations}/{slug}`]: {
        get: {
          operationId: 'runSimulation',
          summary: 'Run a finance simulation',
          description: 'Every other query parameter is an input of the simulation; anything left out uses its default. Add `describe` to get the inputs, units, formulas, and assumptions instead of a result. Percent inputs are entered as 5 for 5%. Row inputs are JSON arrays.',
          parameters: [
            { name: 'slug', in: 'path', required: true, schema: { type: 'string', enum: SIMULATIONS.map((s) => s.slug) }, example: 'black-scholes' },
            { name: 'describe', in: 'query', required: false, allowEmptyValue: true, schema: { type: 'string' } },
            { name: 'inputs', in: 'query', required: false, style: 'form', explode: true, schema: { type: 'object', additionalProperties: true }, example: { s: 100, k: 105, sigma: 25 } },
          ],
          responses: {
            '200': { description: 'Headline result, supporting metrics, and tables', content: { 'application/json': { schema: { type: 'object' } } } },
            '400': { description: 'An input is unknown, out of range, or inconsistent with the others; the message says which' },
            '404': { description: 'No such simulation' },
          },
        },
      },
      [AUTH_PATHS.opportunities]: {
        post: {
          operationId: 'sendOpportunity',
          summary: 'Send a job opportunity to Shreejit Verma',
          description: 'Delivered with the approving person\'s self-reported name and email so he can reply. Limited per approval per day.',
          security: [{ agentAuth: ['opportunities:write'] }],
          requestBody: { required: true, content: { 'application/json': { schema: z.toJSONSchema(opportunitySchema) } } },
          responses: {
            '201': { description: 'Delivered', content: { 'application/json': { schema: { type: 'object', properties: { status: { type: 'string' }, reference: { type: 'string' } } } } } },
            '400': { description: 'Invalid opportunity' },
            '401': { description: 'Missing or invalid token; WWW-Authenticate points to the protected resource metadata' },
            '403': { description: 'Token lacks opportunities:write (an unclaimed agent registration)' },
            '429': { description: 'Daily limit reached' },
          },
        },
      },
      [AGENT_PATHS.resumeJson]: {
        get: {
          operationId: 'getResume',
          summary: 'Full resume as a JSON Resume document',
          responses: {
            '200': {
              description: 'JSON Resume v1.0.0',
              content: { 'application/json': { schema: { $ref: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json' } } },
            },
          },
        },
      },
    },
  };
}
