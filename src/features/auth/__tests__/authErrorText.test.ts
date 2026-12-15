import { AuthError, authErrorText } from '../authService';

const t = (k: string) => (k === 'auth.invalidOtp' ? 'Wrong code' : 'Could not reach the server');

describe('sign-in error text', () => {
  it('adds the server reason so setup problems are visible', () => {
    expect(authErrorText(t, new AuthError('network', 'Unsupported phone provider'))).toBe('Could not reach the server (Unsupported phone provider)');
    expect(authErrorText(t, new AuthError('invalid_otp', 'Token has expired or is invalid'))).toBe('Wrong code (Token has expired or is invalid)');
  });
  it('stays plain when there is no reason', () => {
    expect(authErrorText(t, new AuthError('invalid_otp'))).toBe('Wrong code');
    expect(authErrorText(t, null)).toBe('Could not reach the server');
  });
});
