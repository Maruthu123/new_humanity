export interface Workspace {
  id: string;
  name: string;
  slug: string;
  status: string;
  onboardingStep: number;

  // optional fields (API may not send)
  address?: string;
  timezone?: string;
  contactEmail?: string;
  phoneNumber?: string;
}
