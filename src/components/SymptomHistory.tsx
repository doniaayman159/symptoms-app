import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { History, Trash2, AlertCircle, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

interface SymptomCheck {
  id: string;
  symptoms: string;
  ai_response: string;
  created_at: string;
}

interface ParsedResponse {
  severity: 'low' | 'medium' | 'high';
  summary: string;
}

export default function SymptomHistory() {
  const [checks, setChecks] = useState<SymptomCheck[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();

  const fetchHistory = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from('symptom_checks')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) {
      console.error('Error fetching history:', error);
    } else {
      setChecks(data || []);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchHistory();
  }, [user]);

  const deleteCheck = async (id: string) => {
    const { error } = await supabase
      .from('symptom_checks')
      .delete()
      .eq('id', id);

    if (error) {
      toast({
        title: 'Error',
        description: 'Failed to delete record.',
        variant: 'destructive',
      });
    } else {
      setChecks(checks.filter((check) => check.id !== id));
      toast({
        title: 'Deleted',
        description: 'Symptom check removed from history.',
      });
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'high':
        return <AlertCircle className="h-4 w-4 text-destructive" />;
      case 'medium':
        return <AlertTriangle className="h-4 w-4 text-warning" />;
      default:
        return <CheckCircle2 className="h-4 w-4 text-success" />;
    }
  };

  const parseResponse = (response: string): ParsedResponse | null => {
    try {
      return JSON.parse(response);
    } catch {
      return null;
    }
  };

  if (isLoading) {
    return (
      <Card className="border shadow-md">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border shadow-md">
      <CardHeader>
        <CardTitle className="font-display flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          Recent Checks
        </CardTitle>
        <CardDescription>
          Your symptom check history from the past sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {checks.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            No symptom checks yet. Start by describing your symptoms above.
          </p>
        ) : (
          <div className="space-y-3">
            {checks.map((check) => {
              const parsed = parseResponse(check.ai_response);
              return (
                <div
                  key={check.id}
                  className="flex items-start justify-between p-4 rounded-lg bg-muted/30 border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      {parsed && getSeverityIcon(parsed.severity)}
                      <span className="text-sm text-muted-foreground">
                        {format(new Date(check.created_at), 'MMM d, yyyy h:mm a')}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">
                      {check.symptoms}
                    </p>
                    {parsed && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {parsed.summary}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteCheck(check.id)}
                    className="text-muted-foreground hover:text-destructive shrink-0 ml-2"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}