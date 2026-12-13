import { auth } from './firebaseConfig';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://astra-backend.eryzalabs.cloud/api';

export type ReportType = 'wrong_answer' | 'incorrect_question' | 'typo' | 'inappropriate' | 'other';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';

export interface QuestionReport {
  id?: string;
  userId: string;
  userEmail?: string;
  testId: string;
  testTitle?: string;
  filename?: string;
  questionId: string;
  questionNumber?: number;
  questionText: string;
  reportType: ReportType;
  description: string;
  status?: ReportStatus;
  timestamp?: string;
  createdAt?: number;
  updatedAt?: number;
  adminNotes?: string;
}

const ReportService = {
  /**
   * Submit a report for a question or answer
   */
  async submitReport(report: QuestionReport): Promise<{ success: boolean; reportId: string; message: string }> {
    try {
      const user = auth.currentUser;
      const idToken = await user?.getIdToken().catch(() => null);
      const reportData = {
        ...report,
        userId: user?.uid || report.userId || 'guest',
        userEmail: user?.email || report.userEmail,
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const response = await fetch(`${API_URL}/reports/question`, {
        method: 'POST',
        headers,
        body: JSON.stringify(reportData),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to submit report');
      }

      return await response.json();
    } catch (error) {
      console.error('Error submitting report:', error);
      throw error;
    }
  },

  /**
   * Get all reports (admin only)
   */
  async getAllReports(status?: ReportStatus): Promise<QuestionReport[]> {
    try {
      const url = status
        ? `${API_URL}/reports?status=${status}`
        : `${API_URL}/reports`;

      const headers: Record<string, string> = {};
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const response = await fetch(url, { headers });

      if (!response.ok) {
        throw new Error('Failed to fetch reports');
      }

      const data = await response.json();
      return data.reports || [];
    } catch (error) {
      console.error('Error fetching reports:', error);
      throw error;
    }
  },

  /**
   * Get report statistics (admin only)
   */
  async getReportStats(): Promise<any> {
    try {
      const headers: Record<string, string> = {};
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const response = await fetch(`${API_URL}/reports/stats`, { headers });

      if (!response.ok) {
        throw new Error('Failed to fetch report stats');
      }

      return await response.json();
    } catch (error) {
      console.error('Error fetching report stats:', error);
      throw error;
    }
  },

  /**
   * Update report status (admin only)
   */
  async updateReportStatus(
    reportId: string,
    status: ReportStatus,
    adminNotes?: string
  ): Promise<void> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      if (idToken) headers.Authorization = `Bearer ${idToken}`;

      const response = await fetch(`${API_URL}/reports/${reportId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status, adminNotes }),
      });

      if (!response.ok) {
        throw new Error('Failed to update report');
      }
    } catch (error) {
      console.error('Error updating report:', error);
      throw error;
    }
  },
};

export default ReportService;
