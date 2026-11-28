import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Lightbulb } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export function SuggestQuestionDialog({ categoryId, editionId }: { categoryId: string; editionId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [suggestionText, setSuggestionText] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.suggestQuestion({
        categoryId,
        editionId,
        suggestionText: suggestionText.trim(),
        contactEmail: contactEmail.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success(t('suggestQuestion.success'));
      setSuggestionText('');
      setContactEmail('');
      setOpen(false);
    },
    onError: () => {
      toast.error(t('suggestQuestion.error'));
    },
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestionText.trim().length < 5) return;
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Lightbulb className="mr-2 h-4 w-4" />
          {t('suggestQuestion.button')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('suggestQuestion.title')}</DialogTitle>
          <DialogDescription>{t('suggestQuestion.explain')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Textarea
            value={suggestionText}
            onChange={(e) => setSuggestionText(e.target.value)}
            placeholder={t('suggestQuestion.placeholder')}
            maxLength={1000}
            autoFocus
            required
            minLength={5}
          />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="suggest-question-email" className="text-xs font-normal text-muted-foreground">
              {t('suggestQuestion.emailLabel')}
            </Label>
            <Input
              id="suggest-question-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder={t('suggestQuestion.emailPlaceholder')}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending || suggestionText.trim().length < 5}>
              {mutation.isPending ? t('suggestQuestion.sending') : t('suggestQuestion.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
