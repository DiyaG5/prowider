'use client';

import { useState, useEffect } from 'react';

export default function TestTools() {
  const [logs, setLogs] = useState<string[]>([]);
  const [services, setServices] = useState<{id: string, name: string}[]>([]);

  useEffect(() => {
    fetch('/api/services').then(r => r.json()).then(data => {
      if(data.services) setServices(data.services);
    }).catch(console.error);
  }, []);

  const log = (msg: string) => {
    setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev]);
  };

  const handleResetQuota = async (times: number = 1) => {
    const idempotencyKey = `reset-${Date.now()}`;
    log(`Triggering Reset Quota ${times}x with key ${idempotencyKey}...`);

    const promises = [];
    for (let i = 0; i < times; i++) {
      promises.push(
        fetch('/api/webhook/reset-quota', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idempotency_key: idempotencyKey })
        }).then(async r => {
          const data = await r.json();
          if (!r.ok) throw new Error(data.error);
          return data;
        })
      );
    }

    try {
      const results = await Promise.all(promises);
      const processedCount = results.filter(r => !r.alreadyProcessed).length;
      log(`Success! Actually processed: ${processedCount} times (should be 1). Already processed: ${results.length - processedCount}`);
    } catch (err: any) {
      log(`Error: ${err.message}`);
    }
  };

  const handleGenerateLeads = async () => {
    if (services.length === 0) {
      log('Error: Services not loaded yet');
      return;
    }

    log('Generating 10 simultaneous leads...');
    
    const promises = Array.from({ length: 10 }).map((_, i) => {
      const randomService = services[Math.floor(Math.random() * services.length)];
      return fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: `Test User ${Date.now()}-${i}`,
          phone_number: `555-${Math.floor(1000 + Math.random() * 9000)}-${i}`,
          city: 'Test City',
          service_id: randomService.id,
          description: 'Auto-generated test lead'
        })
      }).then(r => r.json());
    });

    try {
      const results = await Promise.all(promises);
      const successes = results.filter(r => r.success).length;
      const errors = results.filter(r => r.error).length;
      log(`Finished generation. ${successes} successful, ${errors} failed.`);
    } catch (err: any) {
      log(`Generation error: ${err.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Test Tools</h1>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <button 
            onClick={() => handleResetQuota(1)}
            className="bg-white p-6 rounded-xl shadow-md border border-gray-200 hover:border-blue-500 transition-colors text-left"
          >
            <h3 className="font-bold text-lg text-gray-900 mb-2">Reset All Quotas</h3>
            <p className="text-sm text-gray-500">Calls the webhook once to reset all provider leads to 0.</p>
          </button>

          <button 
            onClick={() => handleResetQuota(5)}
            className="bg-white p-6 rounded-xl shadow-md border border-gray-200 hover:border-blue-500 transition-colors text-left"
          >
            <h3 className="font-bold text-lg text-gray-900 mb-2">Trigger Webhook 5x</h3>
            <p className="text-sm text-gray-500">Fires 5 simultaneous requests with the same idempotency key.</p>
          </button>

          <button 
            onClick={handleGenerateLeads}
            className="bg-white p-6 rounded-xl shadow-md border border-gray-200 hover:border-blue-500 transition-colors text-left"
          >
            <h3 className="font-bold text-lg text-gray-900 mb-2">Generate 10 Leads</h3>
            <p className="text-sm text-gray-500">Fires 10 simultaneous lead creation requests to test concurrency locks.</p>
          </button>
        </div>

        <div className="bg-gray-900 rounded-xl shadow-lg overflow-hidden">
          <div className="p-4 border-b border-gray-800 flex justify-between items-center">
            <h3 className="font-mono text-sm font-semibold text-gray-200">Execution Logs</h3>
            <button onClick={() => setLogs([])} className="text-xs text-gray-400 hover:text-white">Clear</button>
          </div>
          <div className="p-4 h-96 overflow-y-auto font-mono text-sm space-y-2">
            {logs.length === 0 ? (
              <p className="text-gray-600 italic">Waiting for events...</p>
            ) : (
              logs.map((l, i) => (
                <div key={i} className="text-green-400">{l}</div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
