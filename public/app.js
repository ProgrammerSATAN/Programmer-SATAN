const socket = io();

const state = {
    streamId: null,
    userId: null,
    username: null,
    donations: {},
    subscribers: {}
};

document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
    connectSocket();
});

function initializeApp() {
    const urlParams = new URLSearchParams(window.location.search);
    state.streamId = urlParams.get('streamId') || 'stream-' + Date.now();
    state.userId = localStorage.getItem('userId') || 'user-' + Math.random();
    state.username = localStorage.getItem('username') || 'Anonymous' + Math.floor(Math.random() * 1000);
    
    localStorage.setItem('userId', state.userId);
    localStorage.setItem('username', state.username);
}

function setupEventListeners() {
    document.getElementById('chat-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
}

function connectSocket() {
    socket.emit('join-stream', {
        streamId: state.streamId,
        userId: state.userId,
        username: state.username
    });

    socket.on('viewer-joined', (data) => {
        document.getElementById('viewer-count').textContent = `Viewers: ${data.viewerCount}`;
        addChatMessage(`${data.username} joined`, 'system');
    });

    socket.on('new-chat-message', (data) => {
        addChatMessage(`${data.username}: ${data.message}`);
    });

    socket.on('donation-received', (data) => {
        state.donations[data.donorId] = (state.donations[data.donorId] || 0) + data.amount;
        addChatMessage(`💰 ${data.username} donated $${data.amount}!`, 'donation');
        updateTotalDonations();
        updateLeaderboard();
    });

    socket.on('virtual-gift-received', (data) => {
        addChatMessage(`🎁 ${data.username} sent ${data.giftName}!`, 'gift');
    });

    socket.on('new-subscriber', (data) => {
        state.subscribers[data.userId] = data.subscriptionTier;
        addChatMessage(`⭐ ${data.username} subscribed!`, 'subscription');
    });
}

function sendMessage() {
    const input = document.getElementById('chat-input');
    const message = input.value.trim();
    if (!message) return;

    socket.emit('chat-message', {
        streamId: state.streamId,
        message,
        username: state.username,
        userId: state.userId
    });

    addChatMessage(`You: ${message}`);
    input.value = '';
}

function addChatMessage(message, type = 'normal') {
    const chatMessages = document.getElementById('chat-messages');
    const messageEl = document.createElement('div');
    messageEl.className = `chat-message ${type}`;
    messageEl.textContent = message;
    chatMessages.appendChild(messageEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendDonation(amount) {
    processDonation(amount);
}

function sendCustomDonation() {
    const amount = parseFloat(document.getElementById('custom-amount').value);
    if (amount && amount > 0) {
        processDonation(amount);
    } else {
        alert('Enter valid amount');
    }
}

function processDonation(amount) {
    const message = prompt('Add message:') || 'Thanks!';
    socket.emit('send-donation', {
        streamId: state.streamId,
        amount,
        message,
        username: state.username,
        donorId: state.userId
    });
    document.getElementById('custom-amount').value = '';
}

function updateTotalDonations() {
    const total = Object.values(state.donations).reduce((a, b) => a + b, 0);
    document.getElementById('total-donations').textContent = `$${total.toFixed(2)}`;
}

function updateLeaderboard() {
    const leaderboard = Object.entries(state.donations)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    const leaderboardList = document.getElementById('leaderboard-list');
    leaderboardList.innerHTML = leaderboard.map((entry, index) => `
        <div class="leaderboard-item">
            <span>#${index + 1}</span>
            <span class="leaderboard-amount">$${entry[1].toFixed(2)}</span>
        </div>
    `).join('');
}

function sendGift(giftName, giftValue) {
    const giftMap = {
        'heart': '❤️',
        'star': '⭐',
        'fire': '🔥',
        'diamond': '💎'
    };

    socket.emit('send-virtual-gift', {
        streamId: state.streamId,
        giftId: Date.now(),
        giftName: giftMap[giftName],
        giftValue,
        username: state.username,
        userId: state.userId
    });
}

function subscribe(tier) {
    const tiers = {
        'tier1': { name: 'Tier 1', price: 4.99 },
        'tier2': { name: 'Tier 2', price: 9.99 },
        'tier3': { name: 'Tier 3 VIP', price: 24.99 }
    };

    const tierData = tiers[tier];
    if (confirm(`Subscribe to ${tierData.name} for $${tierData.price}/month?`)) {
        socket.emit('subscribe', {
            streamId: state.streamId,
            subscriptionTier: tier,
            username: state.username,
            userId: state.userId
        });
        alert(`Subscribed to ${tierData.name}!`);
    }
}

function showPolls() {
    document.getElementById('polls-modal').style.display = 'block';
}

function closePollsModal() {
    document.getElementById('polls-modal').style.display = 'none';
}

function showQA() {
    document.getElementById('qa-modal').style.display = 'block';
}

function closeQAModal() {
    document.getElementById('qa-modal').style.display = 'none';
}

function submitQuestion() {
    const input = document.getElementById('question-input');
    const question = input.value.trim();
    if (!question) return;

    socket.emit('submit-question', {
        streamId: state.streamId,
        question,
        username: state.username,
        userId: state.userId
    });
    input.value = '';
}
