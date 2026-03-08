/**
 * components/DeleteConfirmDialog.tsx
 *
 * A modal confirmation dialog shown before deleting (soft-deleting) a script.
 * The user must explicitly confirm by clicking "Delete" — they can cancel to keep the script.
 *
 * Props:
 *   isOpen     — whether the dialog is visible
 *   scriptTitle — the name of the script being deleted (shown in the dialog)
 *   onConfirm  — called when the user clicks "Delete"
 *   onCancel   — called when the user clicks "Cancel" or the backdrop
 *   isDeleting — true while the delete request is in progress (disables buttons)
 *
 * Usage:
 *   <DeleteConfirmDialog
 *     isOpen={showDialog}
 *     scriptTitle={script.title}
 *     onConfirm={handleDelete}
 *     onCancel={() => setShowDialog(false)}
 *     isDeleting={deleting}
 *   />
 *
 * This is a Client Component ('use client') because it handles click events.
 */

'use client';

interface DeleteConfirmDialogProps {
  isOpen: boolean;
  scriptTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}

export default function DeleteConfirmDialog({
  isOpen,
  scriptTitle,
  onConfirm,
  onCancel,
  isDeleting,
}: DeleteConfirmDialogProps) {
  // If the dialog is not open, render nothing
  if (!isOpen) return null;

  return (
    // Dark semi-transparent backdrop covers the whole screen
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      // Clicking the backdrop cancels the dialog
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      {/* Dialog box — stopPropagation prevents clicking inside from closing the dialog */}
      <div
        className="bg-white rounded-xl shadow-xl max-w-sm w-full mx-4 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Warning icon */}
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100 mx-auto mb-4">
          <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5C2.962 18.333 3.924 20 5.464 20z"
            />
          </svg>
        </div>

        {/* Dialog title */}
        <h2 id="dialog-title" className="text-center text-lg font-semibold text-slate-900 mb-2">
          Delete Script?
        </h2>

        {/* Confirmation message */}
        <p className="text-center text-sm text-slate-600 mb-6">
          Are you sure you want to delete{' '}
          <span className="font-medium text-slate-900">&quot;{scriptTitle}&quot;</span>?
          <br />
          This will hide the script from your library.
        </p>

        {/* Action buttons */}
        <div className="flex gap-3">
          {/* Cancel — keeps the script */}
          <button
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          {/* Confirm delete */}
          <button
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors disabled:opacity-50"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
