import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Search, Loader2, AlertCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface AnalysisResult {
  severity: 'low' | 'medium' | 'high';
  summary: string;
  possibleCauses: string[];
  recommendations: string[];
  disclaimer: string;
}

export default function SymptomChecker() {
  const [symptoms, setSymptoms] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();

  const analyzeSymptoms = async () => {
    if (!symptoms.trim()) {
      toast({
        title: 'Please describe your symptoms',
        description: 'Enter at least a brief description of what you\'re experiencing.',
        variant: 'destructive',
      });
      return;
    }

    if (!user) {
      toast({
        title: 'Please sign in',
        description: 'You need to be signed in to analyze symptoms.',
        variant: 'destructive',
      });
      return;
    }

    setIsAnalyzing(true);
    setResult(null);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-symptoms`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({ symptoms }),
        }
      );

      if (response.status === 429) {
        toast({
          title: 'Rate limit exceeded',
          description: 'Please wait a moment before trying again.',
          variant: 'destructive',
        });
        return;
      }

      if (response.status === 402) {
        toast({
          title: 'Service unavailable',
          description: 'Please try again later.',
          variant: 'destructive',
        });
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to analyze symptoms');
      }

      const data = await response.json();
      setResult(data);

      // Save to database
      const { error: saveError } = await supabase
        .from('symptom_checks')
        .insert({
          user_id: user.id,
          symptoms: symptoms,
          ai_response: JSON.stringify(data),
        });

      if (saveError) {
        console.error('Failed to save symptom check:', saveError);
      }

    } catch (error) {
      console.error('Analysis error:', error);
      toast({
        title: 'Analysis failed',
        description: 'Unable to analyze symptoms. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getSeverityConfig = (severity: string) => {
    switch (severity) {
      case 'high':
        return {
          icon: AlertCircle,
          color: 'text-destructive',
          bg: 'bg-destructive/10',
          border: 'border-destructive/20',
          label: 'Seek Medical Attention',
        };
      case 'medium':
        return {
          icon: AlertTriangle,
          color: 'text-warning',
          bg: 'bg-warning/10',
          border: 'border-warning/20',
          label: 'Monitor Closely',
        };
      default:
        return {
          icon: CheckCircle2,
          color: 'text-success',
          bg: 'bg-success/10',
          border: 'border-success/20',
          label: 'Self-Care Recommended',
        };
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border shadow-md">
        <CardHeader>
          <CardTitle className="font-display flex items-center gap-2">
            <Search className="h-5 w-5 text-primary" />
            Describe Your Symptoms
          </CardTitle>
          <CardDescription>
            Provide a detailed description of what you're experiencing, including duration and severity.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Example: I've had a headache for 2 days, along with mild fever and fatigue. The headache is mostly on the right side and gets worse in bright light..."
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            className="min-h-[140px] resize-none"
          />
          <Button
            onClick={analyzeSymptoms}
            disabled={isAnalyzing || !symptoms.trim()}
            className="w-full gradient-primary hover:opacity-90 transition-opacity"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                Analyzing...
              </>
            ) : (
              <>
                <Search className="h-4 w-4 mr-2" />
                Analyze Symptoms
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card className="border shadow-md animate-fade-in">
          <CardHeader>
            <div className="flex items-start justify-between">
              <CardTitle className="font-display">Analysis Results</CardTitle>
              {(() => {
                const config = getSeverityConfig(result.severity);
                const Icon = config.icon;
                return (
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${config.bg} ${config.color} ${config.border} border`}>
                    <Icon className="h-4 w-4" />
                    {config.label}
                  </span>
                );
              })()}
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <h4 className="font-semibold text-foreground mb-2">Summary</h4>
              <p className="text-muted-foreground">{result.summary}</p>
            </div>

            <div>
              <h4 className="font-semibold text-foreground mb-2">Possible Causes</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                {result.possibleCauses.map((cause, index) => (
                  <li key={index}>{cause}</li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="font-semibold text-foreground mb-2">Recommendations</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                {result.recommendations.map((rec, index) => (
                  <li key={index}>{rec}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 bg-muted/50 rounded-lg border">
              <p className="text-sm text-muted-foreground">
                <strong>Disclaimer:</strong> {result.disclaimer}
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}