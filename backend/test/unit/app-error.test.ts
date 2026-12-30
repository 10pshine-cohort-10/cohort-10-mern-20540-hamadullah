import { expect } from 'chai';
import { AppError } from '../../src/utils/app-error';

describe('AppError', () => {
  it('keeps the status, code and message', () => {
    const error = new AppError(404, 'NOT_FOUND', 'Note not found.');

    expect(error).to.be.instanceOf(Error);
    expect(error.name).to.equal('AppError');
    expect(error.statusCode).to.equal(404);
    expect(error.code).to.equal('NOT_FOUND');
    expect(error.message).to.equal('Note not found.');
  });

  it('builds the standard error body without details', () => {
    expect(new AppError(401, 'UNAUTHENTICATED', 'Log in.').toResponseBody()).to.deep.equal({
      success: false,
      error: { code: 'UNAUTHENTICATED', message: 'Log in.' },
    });
  });

  it('includes field details when given', () => {
    const details = [{ field: 'email', message: 'Required.' }];

    expect(
      new AppError(400, 'VALIDATION_ERROR', 'Fix it.', details).toResponseBody(),
    ).to.deep.equal({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Fix it.', details },
    });
  });
});
