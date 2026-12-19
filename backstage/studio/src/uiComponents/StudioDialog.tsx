import styled from 'styled-components'

/**
 * Building blocks for Studio's modal dialogs (state conflict, publish
 * conflict): a blurred full-screen overlay with a centred panel.
 */

export const DialogOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1000;
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(2px);
  font-family: var(--studio-font-ui);
`

export const DialogBox = styled.div`
  width: 100%;
  max-width: 420px;
  padding: 20px;
  border-radius: 8px;
  background: var(--studio-panel-bg, #282b2f);
  border: 1px solid var(--studio-border-hover);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  color: var(--studio-text-value);
`

export const DialogTitle = styled.h2`
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--studio-text-root);
`

export const DialogMessage = styled.div`
  font-size: 12px;
  line-height: 1.5;
  color: var(--studio-text-label);

  & p + p {
    margin-top: 8px;
  }

  & strong {
    font-weight: 600;
    color: var(--studio-text-value);
  }

  & a {
    color: inherit;
  }
`

export const DialogActions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 18px;
`

export const DialogButton = styled.button`
  flex: 1;
  padding: 8px 12px;
  border-radius: var(--studio-legacy-radius);
  border: 1px solid var(--studio-border-hover);
  background: var(--studio-surface);
  color: var(--studio-text-focus);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;

  &:hover {
    background: var(--studio-surface-hover);
    border-color: var(--studio-focus-ring);
  }

  &:focus-visible {
    outline: 2px solid var(--studio-focus-ring);
    outline-offset: 2px;
  }
`
