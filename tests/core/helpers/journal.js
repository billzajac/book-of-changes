// A journal for core tests: a test app whose units are 1–99.
import { makeJournal } from '../../../app/js/core/journal.js';

export const J = makeJournal({ app: 'test', isUnit: (n) => Number.isInteger(n) && n >= 1 && n <= 99 });
