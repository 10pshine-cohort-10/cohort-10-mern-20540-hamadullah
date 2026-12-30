import type { ReactElement } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Pagination as PaginationInfo } from '../../api/notes';
import { Button } from '../ui/Button';

interface PaginationProps {
  pagination: PaginationInfo;
  onPageChange: (page: number) => void;
}

/** "Previous · Page 2 of 5 · Next". Hidden when everything fits on one page. */
export function Pagination({ pagination, onPageChange }: PaginationProps): ReactElement | null {
  if (pagination.totalPages <= 1) {
    return null;
  }
  return (
    <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-3">
      <Button
        variant="secondary"
        size="sm"
        disabled={!pagination.hasPreviousPage}
        onClick={() => {
          onPageChange(pagination.page - 1);
        }}
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
        Previous
      </Button>
      <p className="text-sm text-ink-muted">
        Page <span className="font-medium text-ink">{pagination.page}</span> of{' '}
        <span className="font-medium text-ink">{pagination.totalPages}</span>
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={!pagination.hasNextPage}
        onClick={() => {
          onPageChange(pagination.page + 1);
        }}
      >
        Next
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
    </nav>
  );
}
