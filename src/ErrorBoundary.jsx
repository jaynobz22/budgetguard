import React from 'react'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, info: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    this.setState({ info })
  }

  render() {
    if (this.state.hasError) {
      const { error, info } = this.state
      const message = error && error.message ? error.message : String(error)
      const stackText = info && info.componentStack ? info.componentStack.split('\n').slice(0, 8).join('\n') : ''
      return (
        <div className="min-h-screen bg-app flex items-center justify-center p-4">
          <div className="bg-panel border border-edge rounded-lg p-6 max-w-md text-center shadow-sm">
            <h2 className="text-accent-bright font-bold mb-2">Oops!</h2>
            <p className="text-accent-bright text-sm mb-2">Something went wrong while rendering.</p>
            {message && (
              <pre className="text-ink text-xs mb-2 whitespace-pre-wrap text-left">{message}</pre>
            )}
            {stackText && (
              <pre className="text-ink text-xs mb-2 whitespace-pre-wrap text-left">{stackText}</pre>
            )}
            <button
              onClick={() => window.location.reload()}
              className="bg-accent text-on-accent py-2 px-4 rounded hover:bg-accent-deep text-sm font-semibold"
            >
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default ErrorBoundary
