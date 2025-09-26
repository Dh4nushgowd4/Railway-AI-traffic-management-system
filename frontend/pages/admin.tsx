import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || '';

interface Complaint {
  id: number;
  category: string;
  subject?: string;
  message: string;
  contact?: string;
  area?: string;
  status: string;
  priority: string;
  admin_response?: string;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
  resolved_by_username?: string;
  user_username?: string;
}

interface ComplaintStats {
  total_complaints: number;
  open_complaints: number;
  in_progress_complaints: number;
  resolved_complaints: number;
  high_priority: number;
  medium_priority: number;
  low_priority: number;
  recent_complaints: number;
}

function ComplaintCard({ complaint, onUpdate }: { complaint: Complaint; onUpdate: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [status, setStatus] = useState(complaint.status);
  const [priority, setPriority] = useState(complaint.priority);
  const [adminResponse, setAdminResponse] = useState(complaint.admin_response || '');

  const updateComplaint = async () => {
    setIsUpdating(true);
    try {
      const token = localStorage.getItem('railway_dss_token');
      if (!token) throw new Error('No auth token');

      const response = await fetch(`${API_BASE}/api/complaints/${complaint.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          status,
          priority,
          admin_response: adminResponse.trim() || null
        })
      });

      if (!response.ok) throw new Error('Failed to update');
      
      onUpdate();
    } catch (error) {
      console.error('Error updating complaint:', error);
      alert('Failed to update complaint');
    } finally {
      setIsUpdating(false);
    }
  };

  const priorityColors = {
    High: 'bg-red-100 text-red-800',
    Medium: 'bg-yellow-100 text-yellow-800',
    Low: 'bg-green-100 text-green-800'
  };

  const statusColors = {
    Open: 'bg-blue-100 text-blue-800',
    'In Progress': 'bg-orange-100 text-orange-800',
    Resolved: 'bg-green-100 text-green-800'
  };

  return (
    <div className="bg-white rounded-lg shadow-md border p-4 mb-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className={`px-2 py-1 text-xs rounded-full ${priorityColors[priority as keyof typeof priorityColors]}`}>
              {priority}
            </span>
            <span className={`px-2 py-1 text-xs rounded-full ${statusColors[status as keyof typeof statusColors]}`}>
              {status}
            </span>
            <span className="text-xs text-gray-500">#{complaint.id}</span>
          </div>
          
          <h3 className="text-sm font-semibold text-gray-900">
            {complaint.subject || `${complaint.category} - ${complaint.area || 'No area'}`}
          </h3>
          
          <div className="text-xs text-gray-500 mt-1">
            {complaint.category} • Created: {new Date(complaint.created_at).toLocaleString()}
            {complaint.contact && ` • Contact: ${complaint.contact}`}
          </div>
        </div>
        
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-blue-600 hover:text-blue-800 text-sm"
        >
          {isExpanded ? 'Collapse' : 'Expand'}
        </button>
      </div>

      <div className="text-sm text-gray-700 mb-3">
        {complaint.message.length > 100 && !isExpanded 
          ? `${complaint.message.substring(0, 100)}...` 
          : complaint.message
        }
      </div>

      {isExpanded && (
        <div className="border-t pt-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700">Status</label>
              <select 
                value={status} 
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 w-full border rounded px-2 py-1 text-sm"
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
            
            <div>
              <label className="block text-xs font-medium text-gray-700">Priority</label>
              <select 
                value={priority} 
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 w-full border rounded px-2 py-1 text-sm"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
            
            <div className="md:col-span-1">
              <div className="text-xs text-gray-500">
                {complaint.resolved_at && (
                  <div>Resolved: {new Date(complaint.resolved_at).toLocaleString()}</div>
                )}
                {complaint.resolved_by_username && (
                  <div>By: {complaint.resolved_by_username}</div>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700">Admin Response</label>
            <textarea
              value={adminResponse}
              onChange={(e) => setAdminResponse(e.target.value)}
              rows={3}
              className="mt-1 w-full border rounded px-3 py-2 text-sm"
              placeholder="Enter admin response..."
            />
          </div>

          <div className="flex justify-end">
            <button
              onClick={updateComplaint}
              disabled={isUpdating}
              className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
            >
              {isUpdating ? 'Updating...' : 'Update Complaint'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPanel() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [stats, setStats] = useState<ComplaintStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [filters, setFilters] = useState({
    status: 'all',
    priority: 'all',
    category: 'all'
  });

  const checkAuth = () => {
    const token = localStorage.getItem('railway_dss_token');
    if (!token) {
      alert('Please log in as admin to access this panel');
      window.location.href = '/login';
      return false;
    }
    
    try {
      // Basic JWT decode to check role (not secure, just for UX)
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.role !== 'admin') {
        alert('Admin access required');
        window.location.href = '/';
        return false;
      }
      return true;
    } catch (error) {
      console.error('Invalid token');
      window.location.href = '/login';
      return false;
    }
  };

  const fetchComplaints = async () => {
    try {
      const token = localStorage.getItem('railway_dss_token');
      if (!token) return;

      const params = new URLSearchParams(filters);
      const response = await fetch(`${API_BASE}/api/complaints?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to fetch complaints');

      const data = await response.json();
      setComplaints(data.complaints || []);
    } catch (error) {
      console.error('Error fetching complaints:', error);
    }
  };

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('railway_dss_token');
      if (!token) return;

      const response = await fetch(`${API_BASE}/api/complaints/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to fetch stats');

      const data = await response.json();
      setStats(data.stats);
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  useEffect(() => {
    if (checkAuth()) {
      setAuthenticated(true);
      fetchStats();
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      fetchComplaints();
    }
  }, [authenticated, filters]);

  useEffect(() => {
    if (authenticated) {
      setLoading(false);
    }
  }, [authenticated]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div>Loading...</div>
      </div>
    );
  }

  if (!authenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Admin Panel - Complaints Management</h1>
              <p className="text-gray-600">Manage user complaints and feedback</p>
            </div>
            <Link href="/" className="text-blue-600 hover:text-blue-800">
              ← Back to Dashboard
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white p-4 rounded-lg shadow">
              <h3 className="text-sm font-medium text-gray-500">Total Complaints</h3>
              <p className="text-2xl font-bold text-blue-600">{stats.total_complaints}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow">
              <h3 className="text-sm font-medium text-gray-500">Open</h3>
              <p className="text-2xl font-bold text-red-600">{stats.open_complaints}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow">
              <h3 className="text-sm font-medium text-gray-500">In Progress</h3>
              <p className="text-2xl font-bold text-orange-600">{stats.in_progress_complaints}</p>
            </div>
            <div className="bg-white p-4 rounded-lg shadow">
              <h3 className="text-sm font-medium text-gray-500">Resolved</h3>
              <p className="text-2xl font-bold text-green-600">{stats.resolved_complaints}</p>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white p-4 rounded-lg shadow mb-6">
          <h3 className="text-lg font-medium mb-4">Filters</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Status</label>
              <select 
                value={filters.status} 
                onChange={(e) => setFilters({...filters, status: e.target.value})}
                className="mt-1 w-full border rounded px-3 py-2"
              >
                <option value="all">All Status</option>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700">Priority</label>
              <select 
                value={filters.priority} 
                onChange={(e) => setFilters({...filters, priority: e.target.value})}
                className="mt-1 w-full border rounded px-3 py-2"
              >
                <option value="all">All Priority</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Category</label>
              <select 
                value={filters.category} 
                onChange={(e) => setFilters({...filters, category: e.target.value})}
                className="mt-1 w-full border rounded px-3 py-2"
              >
                <option value="all">All Categories</option>
                <option value="Complaint">Complaint</option>
                <option value="Feedback">Feedback</option>
                <option value="Suggestion">Suggestion</option>
                <option value="Bug Report">Bug Report</option>
              </select>
            </div>
          </div>
        </div>

        {/* Complaints List */}
        <div>
          <h3 className="text-lg font-medium mb-4">
            Complaints ({complaints.length})
          </h3>
          
          {complaints.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
              No complaints found matching the current filters.
            </div>
          ) : (
            <div>
              {complaints.map((complaint) => (
                <ComplaintCard
                  key={complaint.id}
                  complaint={complaint}
                  onUpdate={() => {
                    fetchComplaints();
                    fetchStats();
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}