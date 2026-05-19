'use client';

import { useEffect, useState } from 'react';

type Provider = {
  id: string;
  name: string;
  monthly_quota: number;
  leads_received_count: number;
  assignments: {
    id: string;
    assigned_at: string;
    lead: {
      customer_name: string;
      city: string;
      service: {
        name: string;
      };
    };
  }[];
};

export default function Dashboard() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchProviders = async () => {
    try {
      const res = await fetch('/api/providers');
      const data = await res.json();
      if (data.providers) {
        setProviders(data.providers);
      }
    } catch (err) {
      console.error('Failed to fetch providers', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProviders();

    const eventSource = new EventSource('/api/sse');
    
    eventSource.onmessage = (event) => {
      // Refresh providers when any SSE event comes in (lead_assigned, quota_reset)
      fetchProviders();
    };

    return () => {
      eventSource.close();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Provider Dashboard</h1>
        
        {loading ? (
          <div className="text-gray-500">Loading providers...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {providers.map(provider => (
              <ProviderCard key={provider.id} provider={provider} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProviderCard({ provider }: { provider: Provider }) {
  const remaining = provider.monthly_quota - provider.leads_received_count;
  const isExhausted = remaining <= 0;

  return (
    <div className={`bg-white rounded-xl shadow-md overflow-hidden border-t-4 ${isExhausted ? 'border-red-500' : 'border-green-500'}`}>
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <h2 className="text-xl font-bold text-gray-900">{provider.name}</h2>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${isExhausted ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
            {remaining} left
          </span>
        </div>
        
        <div className="mb-4">
          <div className="flex justify-between text-sm text-gray-600 mb-1">
            <span>Quota Used</span>
            <span>{provider.leads_received_count} / {provider.monthly_quota}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className={`h-2 rounded-full ${isExhausted ? 'bg-red-500' : 'bg-green-500'}`} 
              style={{ width: `${Math.min(100, (provider.leads_received_count / provider.monthly_quota) * 100)}%` }}
            />
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 uppercase tracking-wider">Recent Leads</h3>
          {provider.assignments.length === 0 ? (
            <p className="text-sm text-gray-500 italic">No leads assigned yet.</p>
          ) : (
            <ul className="space-y-3">
              {provider.assignments.slice(0, 5).map(assignment => (
                <li key={assignment.id} className="text-sm border-l-2 border-blue-500 pl-3">
                  <p className="font-medium text-gray-900">{assignment.lead.customer_name}</p>
                  <p className="text-gray-500">{assignment.lead.service.name} • {assignment.lead.city}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(assignment.assigned_at).toLocaleString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
