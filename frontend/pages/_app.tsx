import '../styles/globals.css';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';

function Header() {
  return (
    <header className="bg-blue-700 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center border-2 border-white shadow-md">
            <div className="w-8 h-8 bg-blue-700 rounded-full flex items-center justify-center">
              <span className="text-white text-sm font-bold">IR</span>
            </div>
          </div>
          <div>
            <div className="text-sm uppercase tracking-wider text-white/90 font-medium">भारतीय रेल</div>
            <div className="text-lg font-bold">INDIAN RAILWAYS</div>
            <div className="text-sm text-white/80">Decision Support System</div>
          </div>
        </div>
        <nav className="hidden md:flex items-center gap-6 text-white/90">
          <a className="hover:text-white font-medium transition-colors" href="#dashboard">Dashboard</a>
          <a className="hover:text-white font-medium transition-colors" href="#whatif">What-if</a>
          <a className="hover:text-white font-medium transition-colors" href="#about">About</a>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="border-t-2 border-blue-100 bg-gradient-to-r from-blue-50 to-cyan-50">
      <div className="max-w-7xl mx-auto px-6 py-6 text-sm text-gray-700 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 bg-blue-700 rounded-full flex items-center justify-center">
            <span className="text-white text-xs font-bold">IR</span>
          </div>
          <span>© {new Date().getFullYear()} Indian Railways — Decision Support Prototype</span>
        </div>
        <div className="text-gray-500 font-medium">
          For demonstration purposes only. Not an official IR system.
        </div>
      </div>
    </footer>
  );
}

import { useEffect, useRef } from 'react';
import io from 'socket.io-client';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
const globalEvents = (typeof window !== 'undefined') ? (window as any).__IR_EVENTS__ = (window as any).__IR_EVENTS__ || {} : {};

// Notification helper functions
const showNotification = (title: string, message: string) => {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      new Notification(title, { body: message, icon: '/images/logo.svg' });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          new Notification(title, { body: message, icon: '/images/logo.svg' });
        }
      });
    }
  }
};

const showEmergencyNotification = (data: any) => {
  const title = '🚨 Emergency Alert';
  const message = `${data.type}: ${data.message}${data.location ? ` at ${data.location}` : ''}`;
  
  // Show browser notification
  showNotification(title, message);
  
  // You could also show a modal or toast notification here
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ir-show-emergency-modal', { 
      detail: { title, message, data } 
    }));
  }
};

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const hideChrome = ['/login', '/auth/login'].includes(router.pathname);
  const socketRef = useRef<any>(null);
  useEffect(() => {
    if (!socketRef.current) {
      socketRef.current = io(BACKEND_URL);
      
      // Standard schedule updates
      socketRef.current.on('scheduleUpdated', (data: any) => {
        globalEvents.schedule = data;
        window.dispatchEvent(new CustomEvent('ir-schedule-updated', { detail: data }));
      });

      // Real-time train position and status updates
      socketRef.current.on('trainUpdated', (data: any) => {
        globalEvents.trains = data;
        window.dispatchEvent(new CustomEvent('ir-train-updated', { detail: data }));
        
        // Show notification for important updates
        if (data.delay > 10 || data.status === 'HOLD') {
          showNotification(`Train ${data.name}`, `Status: ${data.status}${data.delay ? ` - Delayed by ${data.delay} min` : ''}`);
        }
      });

      // Platform and track occupation updates
      socketRef.current.on('platformUpdated', (data: any) => {
        globalEvents.platforms = data;
        window.dispatchEvent(new CustomEvent('ir-platform-updated', { detail: data }));
      });

      // Signal and block section status
      socketRef.current.on('signalUpdated', (data: any) => {
        globalEvents.signals = data;
        window.dispatchEvent(new CustomEvent('ir-signal-updated', { detail: data }));
      });

      // Track maintenance and work blocks
      socketRef.current.on('maintenanceUpdated', (data: any) => {
        globalEvents.maintenance = data;
        window.dispatchEvent(new CustomEvent('ir-maintenance-updated', { detail: data }));
        showNotification('Maintenance Update', `${data.blockName}: ${data.status}`);
      });

      // Emergency alerts and notifications
      socketRef.current.on('emergency', (data: any) => {
        globalEvents.emergency = data;
        window.dispatchEvent(new CustomEvent('ir-emergency', { detail: data }));
        showEmergencyNotification(data);
      });
      
      // Weather and visibility conditions
      socketRef.current.on('weatherUpdated', (data: any) => {
        globalEvents.weather = data;
        window.dispatchEvent(new CustomEvent('ir-weather-updated', { detail: data }));
      });
    }
    return () => {
      if (socketRef.current) {
        // Cleanup all event listeners
        socketRef.current.off('scheduleUpdated');
        socketRef.current.off('trainUpdated');
        socketRef.current.off('platformUpdated');
        socketRef.current.off('signalUpdated');
        socketRef.current.off('maintenanceUpdated');
        socketRef.current.off('emergency');
        socketRef.current.off('weatherUpdated');
        socketRef.current.disconnect();
      }
    };
  }, []);
  return (
    <div className="min-h-screen flex flex-col">
      {!hideChrome && <Header />}
      <main className={`${hideChrome ? '' : 'bg-gray-100'} flex-1`}>
        <Component {...pageProps} />
      </main>
      {!hideChrome && <Footer />}
    </div>
  );
}
