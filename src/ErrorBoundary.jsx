import React from 'react'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    // Report to console for diagnostics
    console.error('BudgetGuard caught an error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-emerald-50 flex items-center justify-center p-4">
          <div className="bg-white border border-emerald-200 rounded-lg p-6 max-w-md text-center shadow-sm">
            <h2 className="text-emerald-700 font-bold mb-2">Oops!</h2>
            <p className="text-emerald-700 text-sm mb-2">
              Something went wrong while rendering. Please reload the page.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="bg-emerald-600 text-white py-2 px-4 rounded hover:bg-emerald-700 text-sm font-semibold"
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
