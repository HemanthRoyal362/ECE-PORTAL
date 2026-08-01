const request = require('supertest');
const express = require('express');

const mockExecuteQuery = jest.fn();

jest.mock('../config/database', () => ({
  executeQuery: mockExecuteQuery,
  connectDB: jest.fn(),
}));

jest.mock('../utils/otp', () => ({
  generateOTP: () => '123456',
  sendOTPEmail: jest.fn().mockResolvedValue()
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('hashed-otp'),
  compare: jest.fn().mockResolvedValue(true),
}));

describe('OTP expiry minutes', () => {
  const setup = () => {
    jest.resetModules();
    const authRouter = require('./auth');
    const app = express();
    app.use(express.json());
    app.use('/auth', authRouter);
    return app;
  };

  beforeEach(() => {
    mockExecuteQuery.mockReset();
    mockExecuteQuery.mockResolvedValue([[{ id: 1 }]]);
    process.env.JWT_SECRET = 'secret';
  });

  it('defaults to 10 when OTP_EXPIRY_MINUTES is missing', async () => {
    delete process.env.OTP_EXPIRY_MINUTES;
    const app = setup();
    await request(app)
      .post('/auth/request-reset')
      .send({ email: 'test@example.com' })
      .expect(200);
    expect(mockExecuteQuery.mock.calls[1][1][1]).toBe(10);
  });

  it('defaults to 10 when OTP_EXPIRY_MINUTES is non-positive', async () => {
    process.env.OTP_EXPIRY_MINUTES = '-5';
    const app = setup();
    await request(app)
      .post('/auth/request-reset')
      .send({ email: 'test@example.com' })
      .expect(200);
    expect(mockExecuteQuery.mock.calls[1][1][1]).toBe(10);
  });

  it('uses provided OTP_EXPIRY_MINUTES when positive', async () => {
    process.env.OTP_EXPIRY_MINUTES = '15';
    const app = setup();
    await request(app)
      .post('/auth/request-reset')
      .send({ email: 'test@example.com' })
      .expect(200);
    expect(mockExecuteQuery.mock.calls[1][1][1]).toBe(15);
  });

  it('checks reset expiry in SQL during password reset', async () => {
    process.env.OTP_EXPIRY_MINUTES = '15';
    const app = setup();

    mockExecuteQuery
      .mockResolvedValueOnce([[{ id: 1, reset_otp: 'hashed-otp' }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    await request(app)
      .post('/auth/reset-password')
      .send({
        email: 'Test@Example.com',
        otp: '123456',
        newPassword: 'NewPassword@123',
      })
      .expect(200);

    expect(mockExecuteQuery.mock.calls[0][0]).toContain('reset_expires > CURRENT_TIMESTAMP');
    expect(mockExecuteQuery.mock.calls[0][1][0]).toBe('test@example.com');
  });
});
