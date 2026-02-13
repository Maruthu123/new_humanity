'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { workspaceAPI, integrationsAPI } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import toast from 'react-hot-toast';

const steps = [
  { id: 1, name: 'Business Info', description: 'Basic details about your business' },
  { id: 2, name: 'Communications', description: 'Connect email & SMS' },
  { id: 3, name: 'Services', description: 'Define your services' },
  { id: 4, name: 'Forms', description: 'Create intake forms' },
  { id: 5, name: 'Inventory', description: 'Set up inventory tracking' },
  { id: 6, name: 'Staff', description: 'Invite your team' },
  { id: 7, name: 'Ready', description: 'Launch your workspace' },
];

interface Workspace {
  id: string;
  name: string;
  address: string;
  timezone: string;
  contactEmail: string;
  phoneNumber: string;
  onboardingStep?: number;
}

interface BusinessInfoForm {
  name: string;
  address: string;
  timezone: string;
  contactEmail: string;
  phoneNumber: string;
}

interface IntegrationForm {
  email: {
    host: string;
    port: string;
    user: string;
    pass: string;
  };
  sms: {
    accountSid: string;
    authToken: string;
    phoneNumber: string;
  };
}

interface Service {
  id: string;
  name: string;
  duration: number;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, updateUser } = useAuthStore();
  const [currentStep, setCurrentStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);

  useEffect(() => {
    if (user?.workspace) {
      setWorkspace(user.workspace);
      setCurrentStep(user.workspace.onboardingStep || 1);
    }
  }, [user]);

  const handleNext = async () => {
    setIsLoading(true);
    try {
      // Update onboarding step
      await workspaceAPI.updateOnboardingStep(currentStep);

      // Refresh user data
      const response = await workspaceAPI.get();
      if (response.data.workspace) {
        updateUser({ workspace: response.data.workspace });
        setWorkspace(response.data.workspace);
        setCurrentStep(response.data.workspace.onboardingStep || currentStep);
      }

      if (currentStep === 7) {
        toast.success('Welcome to CareOps!');
        router.push('/dashboard');
      }
    } catch (error) {
      toast.error('Failed to continue');
    } finally {
      setIsLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <BusinessInfoStep
            onNext={handleNext}
            isLoading={isLoading}
            workspace={workspace}
            setIsLoading={setIsLoading}
          />
        );
      case 2:
        return <CommunicationsStep onNext={handleNext} isLoading={isLoading} setIsLoading={setIsLoading} />;
      case 3:
        return <ServicesStep onNext={handleNext} isLoading={isLoading} setIsLoading={setIsLoading} />;
      case 4:
        return <FormsStep onNext={handleNext} isLoading={isLoading} />;
      case 5:
        return <InventoryStep onNext={handleNext} isLoading={isLoading} />;
      case 6:
        return <StaffStep onNext={handleNext} isLoading={isLoading} />;
      case 7:
        return <ReadyStep onNext={handleNext} isLoading={isLoading} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4">
        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-full font-medium ${
                    currentStep > step.id
                      ? 'bg-primary-600 text-white'
                      : currentStep === step.id
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {currentStep > step.id ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    step.id
                  )}
                </div>
                <div className="ml-3 hidden sm:block">
                  <p className={`text-sm font-medium ${currentStep >= step.id ? 'text-gray-900' : 'text-gray-500'}`}>
                    {step.name}
                  </p>
                  <p className="text-xs text-gray-500">{step.description}</p>
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`hidden sm:block w-12 lg:w-24 h-0.5 mx-4 ${
                      currentStep > step.id ? 'bg-primary-600' : 'bg-gray-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <div className="card">{renderStep()}</div>
      </div>
    </div>
  );
}

// ---------------- Step Components ---------------- //

// Step 1: Business Info
function BusinessInfoStep({
  onNext,
  isLoading,
  workspace,
  setIsLoading,
}: {
  onNext: () => void;
  isLoading: boolean;
  workspace: Workspace | null;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { register, handleSubmit, formState: { errors }, reset } = useForm<BusinessInfoForm>({
    defaultValues: {
      name: workspace?.name || '',
      address: workspace?.address || '',
      timezone: workspace?.timezone || 'America/New_York',
      contactEmail: workspace?.contactEmail || '',
      phoneNumber: workspace?.phoneNumber || '',
    },
  });

  useEffect(() => {
    reset({
      name: workspace?.name || '',
      address: workspace?.address || '',
      timezone: workspace?.timezone || 'America/New_York',
      contactEmail: workspace?.contactEmail || '',
      phoneNumber: workspace?.phoneNumber || '',
    });
  }, [workspace, reset]);

  const onSubmit = async (data: BusinessInfoForm) => {
    setIsLoading(true);
    try {
      await workspaceAPI.update(data);
      onNext();
    } catch (error) {
      toast.error('Failed to save');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Tell us about your business</h2>
        <p className="mt-1 text-gray-600">This information will be displayed on your booking page.</p>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <div>
          <label className="label">Business Name</label>
          <input
            {...register('name', { required: 'Business name is required' })}
            type="text"
            className="input"
            placeholder="Your Business Name"
          />
          {errors.name && <p className="mt-1 text-sm text-danger-500">{errors.name.message}</p>}
        </div>

        <div>
          <label className="label">Address</label>
          <textarea {...register('address')} className="input" rows={3} placeholder="Business address" />
        </div>

        <div>
          <label className="label">Timezone</label>
          <select {...register('timezone')} className="input">
            <option value="America/New_York">Eastern Time (ET)</option>
            <option value="America/Chicago">Central Time (CT)</option>
            <option value="America/Denver">Mountain Time (MT)</option>
            <option value="America/Los_Angeles">Pacific Time (PT)</option>
            <option value="UTC">UTC</option>
            <option value="Europe/London">London (GMT)</option>
            <option value="Europe/Paris">Paris (CET)</option>
            <option value="Asia/Tokyo">Tokyo (JST)</option>
            <option value="Asia/Kolkata">India (IST)</option>
          </select>
        </div>

        <div>
          <label className="label">Contact Email</label>
          <input
            {...register('contactEmail', {
              required: 'Email is required',
              pattern: {
                value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                message: 'Invalid email address',
              },
            })}
            type="email"
            className="input"
            placeholder="contact@yourbusiness.com"
          />
          {errors.contactEmail && <p className="mt-1 text-sm text-danger-500">{errors.contactEmail.message}</p>}
        </div>

        <div>
          <label className="label">Phone Number</label>
          <input {...register('phoneNumber')} type="tel" className="input" placeholder="+1 (555) 000-0000" />
        </div>
      </div>

      <div className="flex justify-end pt-6 border-t">
        <button type="submit" disabled={isLoading} className="btn-primary">
          {isLoading ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </form>
  );
}

// ---------------- Step 2: Communications ---------------- //

function CommunicationsStep({
  onNext,
  isLoading,
  setIsLoading,
}: {
  onNext: () => void;
  isLoading: boolean;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [emailConnected, setEmailConnected] = useState(false);
  const [smsConnected, setSmsConnected] = useState(false);

  const handleConnectEmail = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setIsLoading(true);
    try {
      await integrationsAPI.connect({
        type: 'EMAIL_SMTP',
        name: 'Email',
        config: Object.fromEntries(formData),
      });
      setEmailConnected(true);
      toast.success('Email connected!');
    } catch (error) {
      toast.error('Failed to connect email');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConnectSMS = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setIsLoading(true);
    try {
      await integrationsAPI.connect({
        type: 'SMS_TWILIO',
        name: 'SMS',
        config: Object.fromEntries(formData),
      });
      setSmsConnected(true);
      toast.success('SMS connected!');
    } catch (error) {
      toast.error('Failed to connect SMS');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Connect your communications</h2>
        <p className="mt-1 text-gray-600">Connect at least one channel to start receiving messages.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Email */}
        <div className="border rounded-lg p-6">
          {emailConnected ? (
            <div className="bg-success-50 text-success-600 p-3 rounded-lg flex items-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Connected
            </div>
          ) : (
            <form onSubmit={handleConnectEmail} className="space-y-4">
              <div>
                <label className="label">SMTP Host</label>
                <input name="host" defaultValue="smtp.gmail.com" className="input" />
              </div>
              <div>
                <label className="label">Port</label>
                <input name="port" defaultValue="587" className="input" />
              </div>
              <div>
                <label className="label">Email</label>
                <input name="user" type="email" className="input" />
              </div>
              <div>
                <label className="label">Password</label>
                <input name="pass" type="password" className="input" />
              </div>
              <button type="submit" disabled={isLoading} className="btn-primary w-full">
                Connect Email
              </button>
            </form>
          )}
        </div>

        {/* SMS */}
        <div className="border rounded-lg p-6">
          {smsConnected ? (
            <div className="bg-success-50 text-success-600 p-3 rounded-lg flex items-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Connected
            </div>
          ) : (
            <form onSubmit={handleConnectSMS} className="space-y-4">
              <div>
                <label className="label">Account SID</label>
                <input name="accountSid" className="input" />
              </div>
              <div>
                <label className="label">Auth Token</label>
                <input name="authToken" type="password" className="input" />
              </div>
              <div>
                <label className="label">Phone Number</label>
                <input name="phoneNumber" type="tel" className="input" placeholder="+1234567890" />
              </div>
              <button type="submit" disabled={isLoading} className="btn-primary w-full">
                Connect SMS
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="flex justify-end pt-6 border-t">
        <button
          onClick={onNext}
          disabled={isLoading || (!emailConnected && !smsConnected)}
          className="btn-primary"
        >
          {isLoading ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}

// ---------------- Step 3: Services ---------------- //
function ServicesStep({ onNext, isLoading, setIsLoading }: { onNext: () => void; isLoading: boolean; setIsLoading: React.Dispatch<React.SetStateAction<boolean>> }) {
  const [services, setServices] = useState<Service[]>([]);
  const [showForm, setShowForm] = useState(false);

  const handleCreateService = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setIsLoading(true);
    try {
      const service: Service = {
        id: String(Date.now()),
        name: formData.get('name') as string,
        duration: Number(formData.get('duration')),
      };
      setServices([...services, service]);
      toast.success('Service created!');
      setShowForm(false);
    } catch (error) {
      toast.error('Failed to create service');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Set up your services</h2>
        <p className="mt-1 text-gray-600">Define the services you offer to customers.</p>
      </div>

      {services.length === 0 ? (
        <div className="empty-state py-12">
          <p className="empty-state-title">No services yet</p>
          <button onClick={() => setShowForm(true)} className="btn-primary mt-4">
            Add Service
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {services.map((service) => (
            <div key={service.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <h3 className="font-medium">{service.name}</h3>
                <p className="text-sm text-gray-500">{service.duration} mins</p>
              </div>
              <span className="badge badge-success">Active</span>
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreateService} className="border rounded-lg p-6 space-y-4">
          <h3 className="font-semibold">New Service</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Service Name</label>
              <input name="name" required className="input" />
            </div>
            <div>
              <label className="label">Duration (minutes)</label>
              <input name="duration" type="number" required className="input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={isLoading} className="btn-primary">
              {isLoading ? 'Saving...' : 'Save Service'}
            </button>
          </div>
        </form>
      )}

      <div className="flex justify-end pt-6 border-t">
        <button onClick={onNext} disabled={isLoading || services.length === 0} className="btn-primary">
          Continue
        </button>
      </div>
    </div>
  );
}

// ---------------- Remaining steps (Forms, Inventory, Staff, Ready) ---------------- //

function FormsStep({ onNext, isLoading }: { onNext: () => void; isLoading: boolean }) {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Forms Step</h2>
      <button onClick={onNext} className="btn-primary">
        Continue
      </button>
    </div>
  );
}

function InventoryStep({ onNext, isLoading }: { onNext: () => void; isLoading: boolean }) {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Inventory Step</h2>
      <button onClick={onNext} className="btn-primary">
        Continue
      </button>
    </div>
  );
}

function StaffStep({ onNext, isLoading }: { onNext: () => void; isLoading: boolean }) {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Staff Step</h2>
      <button onClick={onNext} className="btn-primary">
        Continue
      </button>
    </div>
  );
}

function ReadyStep({ onNext, isLoading }: { onNext: () => void; isLoading: boolean }) {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold">Ready to Launch!</h2>
      <button onClick={onNext} className="btn-primary">
        Go to Dashboard
      </button>
    </div>
  );
}
