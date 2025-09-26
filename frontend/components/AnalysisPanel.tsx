import React, { useState } from 'react';
import { apiGet } from '../utils/api';

interface Train {
  id: string;
  name: string;
  type: string;
  priority: number;
  startTime: string;
}

interface Conflict {
  type: string;
  blockId?: string;
  stationId?: string;
  stationName?: string;
  trainA: {
    id: string;
    name: string;
    type: string;
    priority: number;
  };
  trainB: {
    id: string;
    name: string;
    type: string;
    priority: number;
  };
  timeWindow: {
    start: string;
    end: string;
  };
}

interface DelayMetrics {
  totalDelayMinutes: number;
  averageDelayMinutes: number;
  delayedTrainsCount: number;
  totalTrainsCount: number;
}

interface Insight {
  type: string;
  severity: string;
  description: string;
  recommendation: string;
  actionable: boolean;
  conflictId?: string;
}

interface AnalysisResult {
  precedence: Train[];
  conflicts: Conflict[];
  delayMetrics: DelayMetrics;
  insights: Insight[];
}

interface AnalysisPanelProps {
  trains?: any[];
  routes?: any[];
}

const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ trains = [], routes = [] }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  const runAnalysis = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const data = await apiGet('/api/analysis');
      if (data) {
        setAnalysisResult(data as unknown as AnalysisResult);
      } else {
        setError('Failed to retrieve analysis data');
      }
    } catch (err) {
      setError('Error running analysis: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getSeverityClass = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'high': return 'text-red-600';
      case 'medium': return 'text-yellow-600';
      case 'low': return 'text-blue-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <div className="p-4 h-full flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold">Analysis Results</h2>
        <button 
          className={`px-4 py-2 rounded-md ${loading ? 'bg-gray-400' : 'bg-blue-600'} text-white`}
          onClick={runAnalysis}
          disabled={loading}
        >
          {loading ? 'Analyzing...' : 'Run Analysis'}
        </button>
      </div>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {!analysisResult && !loading && !error && (
        <div className="flex flex-col items-center justify-center flex-grow">
          <p className="text-gray-500 text-center">
            Click "Run Analysis" to analyze current train operations and get AI-powered insights.
          </p>
        </div>
      )}

      {analysisResult && (
        <div className="flex flex-col gap-4 overflow-auto">
          {/* Delay Metrics */}
          <div className="border rounded-lg p-4">
            <h3 className="text-lg font-medium mb-2 flex items-center">
              <span className="mr-2">⏱️</span>
              Delay Metrics
            </h3>
            <div className="flex justify-around mt-2">
              <div className="text-center">
                <div className="text-xl font-semibold">{analysisResult.delayMetrics.totalDelayMinutes}</div>
                <div className="text-sm text-gray-500">Total Delay (min)</div>
              </div>
              <div className="text-center">
                <div className="text-xl font-semibold">{analysisResult.delayMetrics.averageDelayMinutes}</div>
                <div className="text-sm text-gray-500">Avg Delay (min)</div>
              </div>
              <div className="text-center">
                <div className="text-xl font-semibold">{analysisResult.delayMetrics.delayedTrainsCount}/{analysisResult.delayMetrics.totalTrainsCount}</div>
                <div className="text-sm text-gray-500">Delayed Trains</div>
              </div>
            </div>
          </div>

          {/* Conflicts */}
          <div className="border rounded-lg p-4">
            <h3 className="text-lg font-medium mb-2 flex items-center">
              <span className="mr-2">⚠️</span>
              Conflicts ({analysisResult.conflicts.length})
            </h3>
            {analysisResult.conflicts.length === 0 ? (
              <p className="text-sm text-gray-500">No conflicts detected</p>
            ) : (
              <ul className="space-y-2">
                {analysisResult.conflicts.slice(0, 3).map((conflict, index) => (
                  <li key={index} className="mb-2">
                    <div className="text-sm font-medium">
                      {conflict.type === 'station' 
                        ? `Station conflict at ${conflict.stationName}`
                        : `Block conflict at ${conflict.blockId}`
                      }
                    </div>
                    <div className="text-xs text-gray-600">
                      {conflict.trainA.name} ({conflict.trainA.type}) vs {conflict.trainB.name} ({conflict.trainB.type})
                    </div>
                    <div className="text-xs text-gray-600">
                      Time: {formatTime(conflict.timeWindow.start)} - {formatTime(conflict.timeWindow.end)}
                    </div>
                  </li>
                ))}
                {analysisResult.conflicts.length > 3 && (
                  <div className="text-xs text-gray-500">
                    +{analysisResult.conflicts.length - 3} more conflicts
                  </div>
                )}
              </ul>
            )}
          </div>

          {/* Train Precedence */}
          <div className="border rounded-lg p-4">
            <h3 className="text-lg font-medium mb-2">
              Train Precedence Order
            </h3>
            <ul className="space-y-1">
              {analysisResult.precedence.slice(0, 5).map((train, index) => (
                <li key={train.id} className="flex items-center">
                  <div className="text-sm">
                    {index + 1}. {train.name}
                  </div>
                  <span className={`ml-2 px-2 py-0.5 text-xs rounded-full ${
                    train.type === 'Express' ? 'bg-green-100 text-green-800' : 
                    train.type === 'Local' ? 'bg-blue-100 text-blue-800' : 
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {train.type}
                  </span>
                </li>
              ))}
              {analysisResult.precedence.length > 5 && (
                <div className="text-xs text-gray-500">
                  +{analysisResult.precedence.length - 5} more trains
                </div>
              )}
            </ul>
          </div>

          {/* AI Recommendations */}
          <div className="border rounded-lg p-4 mb-4">
            <h3 className="text-lg font-medium mb-2">
              AI Recommendations
            </h3>
            {analysisResult.insights.length === 0 ? (
              <p className="text-sm text-gray-500">No recommendations available</p>
            ) : (
              <ul className="space-y-2">
                {analysisResult.insights.map((insight, index) => (
                  <li key={index} className="flex mb-2">
                    <div className={`mr-2 ${getSeverityClass(insight.severity)}`}>
                      {insight.severity === 'high' ? '🔴' : 
                       insight.severity === 'medium' ? '🟠' : '🔵'}
                    </div>
                    <div>
                      <div className="text-sm">{insight.description}</div>
                      <div className="text-xs text-gray-600">
                        Recommendation: {insight.recommendation}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalysisPanel;