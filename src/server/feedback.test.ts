import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  FeedbackValidationError,
  getFeedbackSummary,
  submitConversionFeedback,
} from './feedback';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-feedback-test-'));

test('submitConversionFeedback stores ratings with and without comments and summarizes accurately', () => {
  const storePath = path.join(tmpDir, 'feedback-1.json');

  const r1 = submitConversionFeedback(
    {
      jobId: 'job-101',
      rating: 5,
      comment: '  Crisp layout and fast PDF export!  ',
      fromFormat: 'docx',
      toFormat: 'pdf',
      engineUsed: 'PDF-Lib Engine',
      isGuest: true,
    },
    storePath
  );
  assert.equal(r1.rating, 5);
  assert.equal(r1.comment, 'Crisp layout and fast PDF export!');
  assert.equal(r1.fromFormat, 'DOCX');
  assert.equal(r1.toFormat, 'PDF');

  const r2 = submitConversionFeedback(
    {
      jobId: 'job-102',
      rating: 4,
      comment: '   ',
      fromFormat: 'PNG',
      toFormat: 'WEBP',
      engineUsed: 'Sharp Engine',
      userId: 'user-7',
      isGuest: false,
    },
    storePath
  );
  assert.equal(r2.rating, 4);
  assert.equal(r2.comment, undefined);
  assert.equal(r2.isGuest, false);

  const summary = getFeedbackSummary(storePath);
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.averageRating, 4.5);
  assert.equal(summary.distribution[5], 1);
  assert.equal(summary.distribution[4], 1);
  assert.equal(summary.recent.length, 2);
});

test('submitConversionFeedback updates existing jobId rating instead of duplicating', () => {
  const storePath = path.join(tmpDir, 'feedback-2.json');

  submitConversionFeedback(
    {
      jobId: 'job-edit-1',
      rating: 3,
      comment: 'Okay speed',
      fromFormat: 'SVG',
      toFormat: 'PNG',
    },
    storePath
  );

  const updated = submitConversionFeedback(
    {
      jobId: 'job-edit-1',
      rating: 5,
      comment: 'Re-checked output and image is sharp!',
      fromFormat: 'SVG',
      toFormat: 'PNG',
    },
    storePath
  );

  assert.equal(updated.rating, 5);
  assert.equal(updated.comment, 'Re-checked output and image is sharp!');

  const summary = getFeedbackSummary(storePath);
  assert.equal(summary.totalCount, 1);
  assert.equal(summary.averageRating, 5);
});

test('submitConversionFeedback rejects invalid star ratings and overlong comments', () => {
  const storePath = path.join(tmpDir, 'feedback-3.json');

  assert.throws(
    () => submitConversionFeedback({ jobId: 'bad-1', rating: 0 }, storePath),
    FeedbackValidationError
  );
  assert.throws(
    () => submitConversionFeedback({ jobId: 'bad-2', rating: 6 }, storePath),
    FeedbackValidationError
  );
  assert.throws(
    () => submitConversionFeedback({ jobId: 'bad-3', rating: 4.5 }, storePath),
    FeedbackValidationError
  );
  assert.throws(
    () =>
      submitConversionFeedback(
        { jobId: 'bad-4', rating: 5, comment: 'a'.repeat(501) },
        storePath
      ),
    FeedbackValidationError
  );
});
