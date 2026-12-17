import { API_URL } from './constants';

/**
 * Backend origin for calls made by the Next.js server. Deployed environments
 * set INTERNAL_API_URL to the backend's private endpoint; it is not reachable
 * from browsers, so URLs handed to the client must keep using API_URL.
 */
export const SERVER_API_URL = process.env.INTERNAL_API_URL || API_URL;
export const SERVER_GRAPHQL_API_URL = `${SERVER_API_URL}/graphql`;
