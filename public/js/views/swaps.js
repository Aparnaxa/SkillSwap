import { api } from '../api.js';
import { state } from '../state.js';
import { avatarHtml, closeModal, esc, formatDateTime, icon, openModal, showToast, statusBadge } from '../ui.js';
import { openAuthModal } from './authModal.js';

function openReviewModal(swap, handlers) {
  const html = `
    <p style="margin:0 0 1rem;color:var(--text-muted)">
      Share feedback for <strong>${esc(swap.skillTitle)}</strong> with mentor <strong>${esc(swap.provider.name)}</strong>.
    </p>
    <form id="review-form">
      <div class="form-group">
        <label for="review-rating">Rating</label>
        <select class="select" id="review-rating" name="rating" required>
          <option value="5">★★★★★ — 5 / 5 Outstanding</option>
          <option value="4">★★★★☆ — 4 / 5 Very Helpful</option>
          <option value="3">★★★☆☆ — 3 / 5 Good</option>
          <option value="2">★★☆☆☆ — 2 / 5 Fair</option>
          <option value="1">★☆☆☆☆ — 1 / 5 Needs Improvement</option>
        </select>
      </div>
      <div class="form-group">
        <label for="review-comment">Written Feedback</label>
        <textarea class="textarea" id="review-comment" name="comment" rows="3" placeholder="What was most helpful about this session?"></textarea>
      </div>
      <button type="submit" class="btn btn-primary">Submit Review ${icon('check', 15)}</button>
    </form>
  `;

  openModal('Leave a Session Review', html, (root) => {
    root.querySelector('#review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api.createReview(swap.id, {
          rating: Number(fd.get('rating')),
          comment: fd.get('comment')
        });
        closeModal();
        showToast('Thank you! Your review has been published.', 'success');
        await handlers.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function loadChatMessages(swap, chatBox, handlers) {
  chatBox.innerHTML = '<div class="loading-state" style="padding:1.5rem"><div class="spinner"></div><span>Loading conversation...</span></div>';
  try {
    const { messages } = await api.listMessages(swap.id);
    if (messages.length === 0) {
      chatBox.innerHTML = '<p style="margin:auto;color:var(--text-soft);font-size:0.86rem;text-align:center">No messages yet. Say hello to coordinate your session!</p>';
    } else {
      chatBox.innerHTML = messages
        .map((m) => {
          const mine = m.senderId === state.user.id;
          return `
            <div class="chat-bubble ${mine ? 'mine' : 'theirs'}">
              <div>${esc(m.body)}</div>
              <div class="chat-meta">${esc(mine ? 'You' : m.senderName)} · ${formatDateTime(m.createdAt)}</div>
            </div>
          `;
        })
        .join('');
      chatBox.scrollTop = chatBox.scrollHeight;
    }
    await handlers.refreshUnreadOnly();
  } catch (err) {
    chatBox.innerHTML = `<p style="color:var(--danger);font-size:0.85rem">${esc(err.message)}</p>`;
  }
}

export function renderSwapsView(container, handlers) {
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        ${icon('message', 32)}
        <h3>Sign in to manage your skill swaps</h3>
        <p>Track incoming teaching requests, upcoming bookings, session chats, and verified reviews.</p>
        <button class="btn btn-primary" id="swaps-signin-btn">Sign In / Try Demo ${icon('arrowRight', 15)}</button>
      </div>
    `;
    container.querySelector('#swaps-signin-btn')?.addEventListener('click', () => {
      openAuthModal(() => handlers.refreshAll(), 'login');
    });
    return;
  }

  const allSwaps = state.swaps || [];
  const pendingCount = allSwaps.filter((s) => s.status === 'pending').length;
  const acceptedCount = allSwaps.filter((s) => s.status === 'accepted').length;
  const completedCount = allSwaps.filter((s) => s.status === 'completed').length;

  const filtered = allSwaps.filter((s) => {
    if (state.swapFilterRole !== 'all' && s.direction !== state.swapFilterRole) return false;
    if (state.swapFilterStatus !== 'all' && s.status !== state.swapFilterStatus) return false;
    return true;
  });

  if (!state.selectedSwapId && filtered.length > 0) {
    state.selectedSwapId = filtered[0].id;
  } else if (state.selectedSwapId && !allSwaps.some((s) => s.id === state.selectedSwapId)) {
    state.selectedSwapId = filtered[0]?.id || null;
  }

  const selectedSwap = allSwaps.find((s) => s.id === state.selectedSwapId) || null;

  const swapCardsHtml = filtered.length
    ? filtered
        .map((sw) => {
          const other = sw.direction === 'incoming' ? sw.requester : sw.provider;
          const isSelected = selectedSwap && selectedSwap.id === sw.id;

          let actionButtons = '';
          if (sw.status === 'pending' && sw.direction === 'incoming') {
            actionButtons += `<button class="btn btn-primary btn-sm" data-status-action="accepted" data-swap-id="${sw.id}">${icon('check', 13)} Accept</button>`;
            actionButtons += `<button class="btn btn-danger btn-sm" data-status-action="declined" data-swap-id="${sw.id}">Decline</button>`;
          } else if (sw.status === 'pending' && sw.direction === 'outgoing') {
            actionButtons += `<button class="btn btn-danger btn-sm" data-status-action="cancelled" data-swap-id="${sw.id}">Cancel Request</button>`;
          } else if (sw.status === 'accepted') {
            actionButtons += `<button class="btn btn-accent btn-sm" data-status-action="completed" data-swap-id="${sw.id}">${icon('check', 13)} Mark Completed</button>`;
            actionButtons += `<button class="btn btn-secondary btn-sm" data-status-action="cancelled" data-swap-id="${sw.id}">Cancel</button>`;
          } else if (sw.status === 'completed' && sw.direction === 'outgoing' && !sw.hasReview) {
            actionButtons += `<button class="btn btn-primary btn-sm" data-review-swap="${sw.id}">${icon('star', 13)} Leave Review</button>`;
          }

          return `
            <article class="card swap-card ${isSelected ? 'selected' : ''}" data-select-swap="${sw.id}">
              <div class="card-header">
                <div class="badges-row">
                  ${statusBadge(sw.status)}
                  <span class="badge ${sw.direction === 'incoming' ? 'badge-accent' : 'badge-primary'}">
                    ${sw.direction === 'incoming' ? 'Teaching' : 'Learning'}
                  </span>
                  <span class="badge">${esc(sw.format)}</span>
                </div>
                <span class="badge">${sw.creditsAmount > 0 ? `${icon('coins', 12)} ${sw.creditsAmount} cr` : `${icon('repeat', 12)} Direct Barter`}</span>
              </div>

              <div>
                <h3 class="card-title">${esc(sw.skillTitle)}</h3>
                ${
                  sw.offeredSkillTitle
                    ? `<div style="font-size:0.82rem;color:var(--accent);font-weight:650;margin-top:0.25rem;display:flex;align-items:center;gap:0.35rem">${icon('repeat', 13)} Mutual trade for: ${esc(sw.offeredSkillTitle)}</div>`
                    : ''
                }
                <div style="font-size:0.82rem;color:var(--text-soft);margin-top:0.3rem;display:flex;align-items:center;gap:0.35rem">
                  ${icon('calendar', 13)}
                  <span>Scheduled: <strong>${formatDateTime(sw.scheduledFor)}</strong> (${sw.skillDuration} min)</span>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.65rem;flex-wrap:wrap;padding-top:0.65rem;border-top:1px solid var(--border)">
                <div class="mentor-info">
                  ${avatarHtml(other)}
                  <div>
                    <div style="font-weight:650;font-size:0.86rem">${esc(other.name)}</div>
                    <div class="mentor-meta">
                      ${sw.messageCount} msg${sw.messageCount === 1 ? '' : 's'}
                      ${sw.unreadCount > 0 ? `<strong style="color:var(--danger)">· ${sw.unreadCount} unread</strong>` : ''}
                    </div>
                  </div>
                </div>
                <div class="swap-actions" style="display:flex;gap:0.45rem;flex-wrap:wrap">
                  ${actionButtons}
                  <button class="btn btn-secondary btn-sm" data-open-chat="${sw.id}">${icon('message', 13)} Chat</button>
                </div>
              </div>
            </article>
          `;
        })
        .join('')
    : `
      <div class="empty-state">
        ${icon('repeat', 28)}
        <h3>No swap sessions match this filter</h3>
        <p>Explore the marketplace to book a session or accept incoming teaching requests.</p>
      </div>
    `;

  const chatOther = selectedSwap
    ? selectedSwap.direction === 'incoming'
      ? selectedSwap.requester
      : selectedSwap.provider
    : null;

  const chatPanelHtml = selectedSwap
    ? `
      <div class="chat-header">
        <div class="mentor-info">
          ${avatarHtml(chatOther, 'sm')}
          <div>
            <strong style="font-size:0.94rem;display:block;line-height:1.2">${esc(selectedSwap.skillTitle)}</strong>
            <div style="font-size:0.78rem;color:var(--text-soft)">With ${esc(chatOther.name)}</div>
          </div>
        </div>
        ${statusBadge(selectedSwap.status)}
      </div>
      <div class="chat-messages" id="chat-messages-box"></div>
      <form class="chat-form" id="chat-send-form">
        <input class="input" id="chat-body-input" name="body" required maxlength="2000" placeholder="Write a message to coordinate..." />
        <button type="submit" class="btn btn-primary btn-sm">${icon('send', 14)} Send</button>
      </form>
    `
    : `
      <div style="margin:auto;text-align:center;color:var(--text-soft);padding:2.5rem 1rem">
        ${icon('message', 28)}
        <p style="margin:0.65rem 0 0">Select a swap session on the left to view messages and coordinate details.</p>
      </div>
    `;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>My Swaps &amp; Sessions</h2>
        <p>Credits are held safely in escrow while pending or accepted, and released upon completion.</p>
      </div>
      <div class="tabs-inline">
        <select class="select" id="swap-role-filter" style="width:auto" aria-label="Filter by role">
          <option value="all" ${state.swapFilterRole === 'all' ? 'selected' : ''}>All Roles</option>
          <option value="incoming" ${state.swapFilterRole === 'incoming' ? 'selected' : ''}>Teaching (Incoming)</option>
          <option value="outgoing" ${state.swapFilterRole === 'outgoing' ? 'selected' : ''}>Learning (Outgoing)</option>
        </select>
        <select class="select" id="swap-status-filter" style="width:auto" aria-label="Filter by status">
          <option value="all" ${state.swapFilterStatus === 'all' ? 'selected' : ''}>All Statuses</option>
          <option value="pending" ${state.swapFilterStatus === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="accepted" ${state.swapFilterStatus === 'accepted' ? 'selected' : ''}>Accepted</option>
          <option value="completed" ${state.swapFilterStatus === 'completed' ? 'selected' : ''}>Completed</option>
          <option value="declined" ${state.swapFilterStatus === 'declined' ? 'selected' : ''}>Declined</option>
          <option value="cancelled" ${state.swapFilterStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-tile">
        <div class="kpi-tile-value">${pendingCount}</div>
        <div class="kpi-tile-label">Pending Requests</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${acceptedCount}</div>
        <div class="kpi-tile-label">Accepted Upcoming</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${completedCount}</div>
        <div class="kpi-tile-label">Completed Swaps</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${state.unreadCount}</div>
        <div class="kpi-tile-label">Unread Messages</div>
      </div>
    </div>

    <div class="swaps-layout">
      <div class="swap-list">${swapCardsHtml}</div>
      <aside class="chat-panel">${chatPanelHtml}</aside>
    </div>
  `;

  container.querySelector('#swap-role-filter')?.addEventListener('change', (e) => {
    state.swapFilterRole = e.target.value;
    renderSwapsView(container, handlers);
  });

  container.querySelector('#swap-status-filter')?.addEventListener('change', (e) => {
    state.swapFilterStatus = e.target.value;
    renderSwapsView(container, handlers);
  });

  container.querySelectorAll('[data-select-swap], [data-open-chat]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.hasAttribute('data-select-swap') && e.target.closest('.swap-actions') && !e.target.closest('[data-open-chat]')) {
        return;
      }
      const id = Number(el.getAttribute('data-select-swap') || el.getAttribute('data-open-chat'));
      state.selectedSwapId = id;
      renderSwapsView(container, handlers);
    });
  });

  container.querySelectorAll('[data-status-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const swapId = Number(btn.getAttribute('data-swap-id'));
      const status = btn.getAttribute('data-status-action');
      try {
        const res = await api.updateSwapStatus(swapId, status);
        state.user = res.user;
        showToast(`Swap marked as ${status}.`, 'success');
        await handlers.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelectorAll('[data-review-swap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const swapId = Number(btn.getAttribute('data-review-swap'));
      const swap = allSwaps.find((s) => s.id === swapId);
      if (swap) openReviewModal(swap, handlers);
    });
  });

  if (selectedSwap) {
    const chatBox = container.querySelector('#chat-messages-box');
    loadChatMessages(selectedSwap, chatBox, handlers);

    container.querySelector('#chat-send-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = container.querySelector('#chat-body-input');
      const body = input.value.trim();
      if (!body) return;
      try {
        await api.sendMessage(selectedSwap.id, body);
        input.value = '';
        await loadChatMessages(selectedSwap, chatBox, handlers);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }
}
