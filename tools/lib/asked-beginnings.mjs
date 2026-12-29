// Observe the list requested by a caller while keeping the real pictures and maps.
import { mock } from 'node:test';
import * as actual from '../../engine/beginnings.js';

export * from '../../engine/beginnings.js';
export const beginnings = mock.fn(actual.beginnings);
export const readyPictures = mock.fn(actual.readyPictures);
