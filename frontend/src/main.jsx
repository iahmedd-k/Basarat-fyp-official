import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('[React ErrorBoundary caught]:', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '30px', background: '#fafbfc', fontFamily: 'sans-serif' }}>
          <div style={{ maxWidth: '600px', width: '100%', background: '#fff', borderRadius: '16px', padding: '32px', boxShadow: '0 4px 24px rgba(0,0,0,0.06)', border: '1px solid #fee2e2' }}>
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', color: '#991b1b', margin: '0 0 12px 0' }}>Something went wrong</h2>
            <p style={{ fontSize: '14px', color: '#6b7280', margin: '0 0 20px 0' }}>The application encountered an unexpected error while rendering.</p>
            <pre style={{ background: '#fef2f2', color: '#b91c1c', padding: '16px', borderRadius: '8px', fontSize: '12px', overflowX: 'auto', marginBottom: '20px' }}>
              {this.state.error?.stack || this.state.error?.message || String(this.state.error)}
            </pre>
            <button
              onClick={() => {
                localStorage.clear()
                sessionStorage.clear()
                window.location.href = '/'
              }}
              style={{ background: '#059669', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '9999px', fontSize: '14px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              Reset Session &amp; Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

