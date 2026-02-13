'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { workspaceAPI, bookingsAPI, inboxAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';

interface DashboardData {
  todayBookings: any[];
  upcomingBookings: any[];
  bookingStats: Record<string, number>;
  contactStats: Record<string, number>;
  pendingForms: number;
  overdueForms: number;
  lowStockItems: any[];
  unreadConversations: number;
  recentContacts: any[];
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const response = await workspaceAPI.getDashboard();
      setData(response.data.dashboard);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="loading-spinner w-10 h-10 border-4"></div>
      </div>
    );
  }

  const stats = [
    {
      name: "Today's Bookings",
      value: data?.todayBookings?.length || 0,
      icon: (
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      color: 'bg-primary-100 text-primary-600',
      href: '/dashboard/bookings',
    },
    {
      name: 'Pending Forms',
      value: data?.pendingForms || 0,
      icon: (
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
      color: 'bg-warning-50 text-warning-600',
      href: '/dashboard/forms',
    },
    {
      name: 'Unread Messages',
      value: data?.unreadConversations || 0,
      icon: (
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      ),
      color: 'bg-success-50 text-success-600',
      href: '/dashboard/inbox',
    },
    {
      name: 'Low Stock Items',
      value: data?.lowStockItems?.length || 0,
      icon: (
        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
      color: 'bg-danger-50 text-danger-600',
      href: '/dashboard/inventory',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">
          Welcome back, {user?.firstName}! Here's what's happening today.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <Link key={stat.name} href={stat.href}>
            <div className="stat-card hover:shadow-md transition-shadow">
              <div className={`stat-icon ${stat.color}`}>{stat.icon}</div>
              <div>
                <p className="text-sm text-gray-500">{stat.name}</p>
                <p className="text-3xl font-bold">{stat.value}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Bookings */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Today's Bookings</h2>
            <Link href="/dashboard/bookings" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
              View all
            </Link>
          </div>
          {data?.todayBookings?.length === 0 ? (
            <div className="empty-state py-8">
              <svg className="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p className="empty-state-title">No bookings today</p>
              <p className="empty-state-description">Your schedule is clear</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.todayBookings?.slice(0, 5).map((booking: any) => (
                <div
                  key={booking.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                      <span className="text-primary-600 font-medium">
                        {booking.contact?.firstName?.[0]}{booking.contact?.lastName?.[0]}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium">
                        {booking.contact?.firstName} {booking.contact?.lastName}
                      </p>
                      <p className="text-sm text-gray-500">
                        {booking.service?.name} • {format(new Date(booking.startTime), 'h:mm a')}
                      </p>
                    </div>
                  </div>
                  <span className={`badge ${
                    booking.status === 'CONFIRMED' ? 'badge-success' :
                    booking.status === 'PENDING' ? 'badge-warning' :
                    'badge-gray'
                  }`}>
                    {booking.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Bookings */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Upcoming Bookings</h2>
            <Link href="/dashboard/bookings" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
              View all
            </Link>
          </div>
          {data?.upcomingBookings?.length === 0 ? (
            <div className="empty-state py-8">
              <svg className="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="empty-state-title">No upcoming bookings</p>
              <p className="empty-state-description">All caught up!</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.upcomingBookings?.slice(0, 5).map((booking: any) => (
                <div
                  key={booking.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <p className="font-medium">
                      {booking.contact?.firstName} {booking.contact?.lastName}
                    </p>
                    <p className="text-sm text-gray-500">
                      {booking.service?.name} • {format(new Date(booking.startTime), 'MMM d, h:mm a')}
                    </p>
                  </div>
                  <span className="badge badge-primary">
                    {format(new Date(booking.startTime), 'MMM d')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Contacts */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Recent Contacts</h2>
            <Link href="/dashboard/contacts" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
              View all
            </Link>
          </div>
          {data?.recentContacts?.length === 0 ? (
            <div className="empty-state py-8">
              <svg className="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <p className="empty-state-title">No contacts yet</p>
              <p className="empty-state-description">Contacts will appear here when they submit forms</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.recentContacts?.slice(0, 5).map((contact: any) => (
                <div
                  key={contact.id}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center">
                      <span className="text-gray-600 font-medium">
                        {contact.firstName?.[0]}{contact.lastName?.[0]}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium">{contact.firstName} {contact.lastName}</p>
                      <p className="text-sm text-gray-500">{contact.email || contact.phone}</p>
                    </div>
                  </div>
                  <span className={`badge ${
                    contact.status === 'NEW' ? 'badge-primary' :
                    contact.status === 'CONTACTED' ? 'badge-success' :
                    contact.status === 'QUALIFIED' ? 'badge-warning' :
                    'badge-gray'
                  }`}>
                    {contact.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Low Stock Alerts</h2>
            <Link href="/dashboard/inventory" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
              View all
            </Link>
          </div>
          {data?.lowStockItems?.length === 0 ? (
            <div className="empty-state py-8">
              <svg className="empty-state-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="empty-state-title">All stocked up!</p>
              <p className="empty-state-description">No inventory issues</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data?.lowStockItems?.slice(0, 5).map((item: any) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 bg-danger-50 rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-danger-100 rounded-lg flex items-center justify-center">
                      <svg className="w-5 h-5 text-danger-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    </div>
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-sm text-danger-600">
                        {item.currentQuantity} / {item.minQuantity} {item.unit}
                      </p>
                    </div>
                  </div>
                  <button className="btn-secondary text-sm py-1">
                    Restock
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
