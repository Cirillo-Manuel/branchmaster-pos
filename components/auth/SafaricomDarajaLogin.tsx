'use client';

import { useState } from 'react';
import Image from 'next/image';

/**
 * Safaricom Daraja 3.0 Login Page - Styled Component
 * Recreated based on visual description
 */
export default function SafaricomDarajaLogin() {
  const [email, setEmail] = useState('mcmmanuel4@gmail.com');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    // Handle login logic here
    setTimeout(() => setIsLoading(false), 1000);
  };

  return (
    <div className="safaricom-login-container">
      <style jsx>{`
        .safaricom-login-container {
          min-height: 100vh;
          background: linear-gradient(135deg, #f0f9f4 0%, #fff9e6 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        }

        .login-card {
          background: white;
          border-radius: 16px;
          box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
          padding: 3rem;
          width: 100%;
          max-width: 450px;
          position: relative;
          overflow: hidden;
        }

        .login-card::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          background: linear-gradient(90deg, #00a651 0%, #ffd700 100%);
        }

        .logo-container {
          margin-bottom: 2rem;
        }

        .logo {
          height: 40px;
          width: auto;
        }

        .title {
          font-size: 2.5rem;
          font-weight: 700;
          color: #00a651;
          margin: 0 0 0.5rem 0;
          line-height: 1.2;
        }

        .welcome-text {
          font-size: 1rem;
          color: #666;
          margin-bottom: 1.5rem;
        }

        .instruction-text {
          font-size: 0.9rem;
          color: #888;
          margin-bottom: 2rem;
          line-height: 1.5;
        }

        .form-group {
          margin-bottom: 1.5rem;
        }

        .form-label {
          display: block;
          font-size: 0.875rem;
          font-weight: 500;
          color: #333;
          margin-bottom: 0.5rem;
        }

        .input-wrapper {
          position: relative;
        }

        .form-input {
          width: 100%;
          padding: 0.875rem 2.5rem 0.875rem 1rem;
          border: 2px solid #e0e0e0;
          border-radius: 8px;
          font-size: 1rem;
          transition: all 0.2s;
          box-sizing: border-box;
        }

        .form-input:focus {
          outline: none;
          border-color: #00a651;
          box-shadow: 0 0 0 3px rgba(0, 166, 81, 0.1);
        }

        .input-clear-btn,
        .password-toggle {
          position: absolute;
          right: 0.75rem;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          color: #999;
          padding: 0.25rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .input-clear-btn:hover,
        .password-toggle:hover {
          color: #666;
        }

        .login-button {
          width: 100%;
          padding: 0.875rem;
          background: #00a651;
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 1rem;
        }

        .login-button:hover {
          background: #008a43;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(0, 166, 81, 0.3);
        }

        .login-button:active {
          transform: translateY(0);
        }

        .login-button:disabled {
          background: #ccc;
          cursor: not-allowed;
          transform: none;
        }

        .links-container {
          margin-top: 1.5rem;
          text-align: center;
        }

        .link {
          color: #00a651;
          text-decoration: none;
          font-size: 0.875rem;
          display: inline-block;
          margin: 0 0.5rem;
        }

        .link:hover {
          text-decoration: underline;
        }

        .divider {
          margin: 1.5rem 0;
          text-align: center;
          color: #ccc;
          font-size: 0.875rem;
        }
      `}</style>

      <div className="login-card">
        {/* Logo */}
        <div className="logo-container">
          <div className="logo">
            <span style={{ color: '#00a651', fontSize: '1.5rem', fontWeight: 'bold' }}>
              Safaricom
            </span>
          </div>
        </div>

        {/* Title */}
        <h1 className="title">Daraja 3.0</h1>
        <p className="welcome-text">Welcome back</p>
        <p className="instruction-text">
          Use your Email Address/Username and password to log in to Daraja.
        </p>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          {/* Email/Username Field */}
          <div className="form-group">
            <label className="form-label">Email Address/Username</label>
            <div className="input-wrapper">
              <input
                type="text"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email or username"
              />
              {email && (
                <button
                  type="button"
                  className="input-clear-btn"
                  onClick={() => setEmail('')}
                  aria-label="Clear input"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M8 0C3.58 0 0 3.58 0 8s3.58 8 8 8 8-3.58 8-8-3.58-8-8-8zm3.5 10.5L10.5 12 8 9.5 5.5 12 4.5 10.5 7 8 4.5 5.5 5.5 4 8 6.5 10.5 4l1.5 1.5L9.5 8l2-2.5z"/>
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Password Field */}
          <div className="form-group">
            <label className="form-label">Password</label>
            <div className="input-wrapper">
              <input
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                  {showPassword ? (
                    <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM10 3C3.373 3 0 10 0 10s3.373 7 10 7 10-7 10-7-3.373-7-10-7zm0 12.5c-3.315 0-6.25-2.435-7.813-5C3.75 7.435 6.685 5 10 5c3.315 0 6.25 2.435 7.813 5-1.563 2.565-4.498 5-7.813 5z"/>
                  ) : (
                    <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM10 3C3.373 3 0 10 0 10s3.373 7 10 7 10-7 10-7-3.373-7-10-7zm0 12.5c-3.315 0-6.25-2.435-7.813-5C3.75 7.435 6.685 5 10 5c3.315 0 6.25 2.435 7.813 5-1.563 2.565-4.498 5-7.813 5z"/>
                  )}
                </svg>
              </button>
            </div>
          </div>

          {/* Login Button */}
          <button
            type="submit"
            className="login-button"
            disabled={isLoading || !email || !password}
          >
            {isLoading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        {/* Links */}
        <div className="links-container">
          <a href="#" className="link">Forgot your password?</a>
          <span className="divider">|</span>
          <a href="#" className="link">Don't have an account yet? Sign Up</a>
        </div>
      </div>
    </div>
  );
}

