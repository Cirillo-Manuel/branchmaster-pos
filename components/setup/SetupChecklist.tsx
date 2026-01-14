'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getSetupSteps, SetupStep } from '@/lib/services/setup-status';
import { CheckCircle, Circle, AlertCircle, X, ArrowRight } from 'lucide-react';
import { useBranchFilter } from '@/lib/hooks/useBranchFilter';

export default function SetupChecklist() {
  const router = useRouter();
  const { companyId } = useBranchFilter();
  const [steps, setSteps] = useState<SetupStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!companyId) return;

    const loadSteps = async () => {
      try {
        const setupSteps = await getSetupSteps(companyId);
        setSteps(setupSteps);
        
        // Check if all required steps are complete
        const allRequiredComplete = setupSteps
          .filter(step => step.required)
          .every(step => step.completed);
        
        // Auto-dismiss if all required steps are complete
        if (allRequiredComplete) {
          setDismissed(true);
        }
      } catch (error) {
        console.error('Error loading setup steps:', error);
      } finally {
        setLoading(false);
      }
    };

    loadSteps();
  }, [companyId]);

  // Don't show if dismissed or all steps complete
  if (dismissed || loading || steps.length === 0) {
    return null;
  }

  const completedCount = steps.filter(step => step.completed).length;
  const totalCount = steps.length;
  const progress = (completedCount / totalCount) * 100;

  // Only show if there are incomplete steps
  const hasIncompleteSteps = steps.some(step => !step.completed);
  if (!hasIncompleteSteps) {
    return null;
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-blue-200 p-6 mb-6">
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-gray-900">Complete Your Setup</h3>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Finish setting up your account to unlock all features. {completedCount} of {totalCount} steps completed.
          </p>
          
          {/* Progress Bar */}
          <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        
        <button
          onClick={() => setDismissed(true)}
          className="text-gray-400 hover:text-gray-600 ml-4"
          title="Dismiss"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Setup Steps */}
      <div className="space-y-3">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
              step.completed
                ? 'bg-green-50 border border-green-200'
                : 'bg-gray-50 border border-gray-200 hover:bg-gray-100 cursor-pointer'
            }`}
            onClick={() => !step.completed && router.push(step.link)}
          >
            {step.completed ? (
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
            ) : (
              <Circle className="w-5 h-5 text-gray-400 flex-shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className={`text-sm font-medium ${
                  step.completed ? 'text-green-900' : 'text-gray-900'
                }`}>
                  {step.name}
                </p>
                {step.required && (
                  <span className="text-xs text-red-600 font-medium">Required</span>
                )}
              </div>
              <p className={`text-xs mt-0.5 ${
                step.completed ? 'text-green-700' : 'text-gray-600'
              }`}>
                {step.description}
              </p>
            </div>
            {!step.completed && (
              <ArrowRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

