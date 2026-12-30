import type { Response } from 'supertest';
import type { ErrorResponseBody } from '../../src/utils/app-error';

/** A user as it arrives in JSON (dates become strings). */
export interface UserJson {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

/** Supertest types `response.body` as `any`; these helpers give it a real type. */
export function bodyOf(response: Response): { success: boolean } {
  return response.body as { success: boolean };
}

export function errorOf(response: Response): ErrorResponseBody['error'] {
  return (response.body as ErrorResponseBody).error;
}

export function userOf(response: Response): UserJson {
  return (response.body as { success: true; data: { user: UserJson } }).data.user;
}

/** A note as it arrives in JSON. */
export interface NoteJson {
  id: number;
  title: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteSummaryJson {
  id: number;
  title: string;
  excerpt: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotePageJson {
  notes: NoteSummaryJson[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export function noteOf(response: Response): NoteJson {
  return (response.body as { data: { note: NoteJson } }).data.note;
}

export function notePageOf(response: Response): NotePageJson {
  return (response.body as { data: NotePageJson }).data;
}
