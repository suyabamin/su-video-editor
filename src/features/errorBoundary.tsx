import * as React from 'react';

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Simple Error Boundary component - passes children through
 */
export function ErrorBoundary({ children, fallback }: ErrorBoundaryProps) {
  return children ? children : fallback;
}