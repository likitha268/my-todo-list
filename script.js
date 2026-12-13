
import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged,
    signOut
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    doc
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// FIREBASE CONFIGURATION

const firebaseConfig = {
    apiKey: "AIzaSyCd_Ai-g4VqmgjiEfdgo6FXGtHik7zzFRc",
    authDomain: "likitha-todo-list.firebaseapp.com",
    projectId: "likitha-todo-list",
    storageBucket: "likitha-todo-list.firebasestorage.app",
    messagingSenderId: "398806993937",
    appId: "1:398806993937:web:c9f75c25f1acb7fd98f5b0"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 12-HOUR AM/PM TIME PICKER

function createTimePicker(inputId, prefix) {

    const originalInput = document.getElementById(inputId);

    originalInput.style.display = "none";

    const wrapper = document.createElement("div");
    wrapper.style.display = "flex";
    wrapper.style.gap = "8px";
    wrapper.style.marginBottom = "15px";
    wrapper.style.alignItems = "center";

    function createSelect(id, ariaLabel) {

        const select = document.createElement("select");

        select.id = id;
        select.setAttribute("aria-label", ariaLabel);
        select.style.flex = "1";
        select.style.minWidth = "0";

        wrapper.appendChild(select);

        return select;
    }

    const hourSelect = createSelect(prefix + "Hour", "Hour");
    const minuteSelect = createSelect(prefix + "Minute", "Minute");
    const periodSelect = createSelect(prefix + "Period", "AM or PM");

    for (let i = 1; i <= 12; i++) {

        const option = document.createElement("option");

        option.value = String(i).padStart(2, "0");
        option.textContent = String(i);

        hourSelect.appendChild(option);
    }

    for (let i = 0; i < 60; i++) {

        const option = document.createElement("option");

        option.value = String(i).padStart(2, "0");
        option.textContent = String(i).padStart(2, "0");

        minuteSelect.appendChild(option);
    }

    ["AM", "PM"].forEach(function(period) {

        const option = document.createElement("option");

        option.value = period;
        option.textContent = period;

        periodSelect.appendChild(option);
    });

    originalInput.after(wrapper);

    function updateOriginalInput() {

        let hour = Number(hourSelect.value);

        const minute = minuteSelect.value;
        const period = periodSelect.value;

        if (period === "AM" && hour === 12) {
            hour = 0;
        } else if (period === "PM" && hour !== 12) {
            hour += 12;
        }

        originalInput.value =
            String(hour).padStart(2, "0") + ":" + minute;
    }

    function setTime(value) {

        if (!value) {

            hourSelect.value = "09";
            minuteSelect.value = "00";
            periodSelect.value = "AM";

            originalInput.value = "";

            return;
        }

        const parts = value.split(":");

        let hour = Number(parts[0]);
        const minute = parts[1];

        const period = hour >= 12 ? "PM" : "AM";

        hour = hour % 12;

        if (hour === 0) {
            hour = 12;
        }

        hourSelect.value = String(hour).padStart(2, "0");
        minuteSelect.value = minute;
        periodSelect.value = period;

        originalInput.value = value;
    }

    function getTime() {

        updateOriginalInput();

        return originalInput.value;
    }

    hourSelect.addEventListener("change", updateOriginalInput);
    minuteSelect.addEventListener("change", updateOriginalInput);
    periodSelect.addEventListener("change", updateOriginalInput);

    setTime("");

    return {
        getTime: getTime,
        setTime: setTime
    };
}

const addTimePicker = createTimePicker(
    "taskTime",
    "add"
);

const editTimePicker = createTimePicker(
    "editTaskTime",
    "edit"
);

// FORMAT TIME FOR DISPLAY

function formatTime(time) {

    if (!time) return "";

    const parts = time.split(":");

    let hour = Number(parts[0]);

    const minute = parts[1];

    const period = hour >= 12 ? "PM" : "AM";

    hour = hour % 12;

    if (hour === 0) {
        hour = 12;
    }

    return hour + ":" + minute + " " + period;
}

// FREE TASK NOTIFICATIONS

async function requestNotificationPermission() {

    if (!("Notification" in window)) {
        alert("Your browser does not support notifications.");
        return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
        alert("Notifications enabled successfully! 💗");
        checkDueDateReminders();
    } else {
        alert("Notification permission was not granted.");
    }
}

// ENABLE REMINDERS BUTTON

document.getElementById("enableRemindersBtn").addEventListener(
    "click",
    requestNotificationPermission
);

// VARIABLES

let tasks = [];
let currentUser = null;
let isReady = false;
let currentFilter = "all";
let searchText = "";
let editingTaskIndex = null;

// PAGE NAVIGATION

const addTaskPage = document.getElementById("addTaskPage");
const myTasksPage = document.getElementById("myTasksPage");

function showAddTaskPage() {
    addTaskPage.hidden = false;
    myTasksPage.hidden = true;
}

function showMyTasksPage() {
    addTaskPage.hidden = true;
    myTasksPage.hidden = false;
    displayTasks();
}

// NAVIGATION BUTTONS

document.getElementById("viewTasksBtn").addEventListener(
    "click",
    showMyTasksPage
);

document.getElementById("addAnotherTaskBtn").addEventListener(
    "click",
    showAddTaskPage
);

// TASK COLLECTION

function getTaskCollection() {
    return collection(db, "users", currentUser.uid, "tasks");
}

// UPDATE DASHBOARD

function updateDashboard() {

    const total = tasks.length;

    const completed = tasks.filter(function(task) {
        return task.completed;
    }).length;

    const pending = total - completed;

    const percentage = total === 0
        ? 0
        : Math.round((completed / total) * 100);

    document.getElementById("totalTasks").textContent = total;
    document.getElementById("completedTasks").textContent = completed;
    document.getElementById("pendingTasks").textContent = pending;

    document.getElementById("progressPercentage").textContent =
        "Progress: " + percentage + "%";

    document.getElementById("progressFill").style.width =
        percentage + "%";
}

// CHECK TASK DUE DATES AND REMINDER TIMES

function checkDueDateReminders() {

    if (!("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const now = new Date();

    const today = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");

    const currentTime =
        String(now.getHours()).padStart(2, "0") +
        ":" +
        String(now.getMinutes()).padStart(2, "0");

    tasks.forEach(function(task) {

        if (!task.dueDate || task.completed) return;

        let reminderType = "";

        if (task.dueDate < today) {

            reminderType = "Overdue";

        } else if (task.dueDate === today) {

            if (
                task.reminderTime &&
                currentTime < task.reminderTime
            ) {
                return;
            }

            reminderType = "DueToday";
        }

        if (!reminderType) return;

        const reminderKey =
            "reminder-" +
            (task.id || task.createdAt || task.text) +
            "-" +
            task.dueDate +
            "-" +
            (task.reminderTime || "any");

        if (localStorage.getItem(reminderKey)) return;

        new Notification(
            reminderType === "Overdue"
                ? "Overdue Task! 🔴"
                : "Task Reminder! 💗",
            {
                body: task.text
            }
        );

        localStorage.setItem(reminderKey, "shown");
    });
}

// CHECK REMINDERS EVERY 30 SECONDS

setInterval(function() {

    if (isReady) {
        checkDueDateReminders();
    }

}, 30000);

// DISPLAY TASKS

function displayTasks() {

    const taskList = document.getElementById("taskList");

    taskList.innerHTML = "";

    document.getElementById("taskCount").textContent =
        "Total Tasks: " + tasks.length;

    updateDashboard();

    const filteredTasks = tasks.filter(function(task) {

        if (currentFilter === "pending" && task.completed) {
            return false;
        }

        if (currentFilter === "completed" && !task.completed) {
            return false;
        }

        if (!task.text.toLowerCase().includes(searchText)) {
            return false;
        }

        return true;
    });

    if (filteredTasks.length === 0) {

        const message = document.createElement("p");

        message.textContent = searchText
            ? "No matching tasks found 🔍"
            : "No tasks here yet! ✨";

        taskList.appendChild(message);
        return;
    }

    filteredTasks.forEach(function(task) {

        const index = tasks.indexOf(task);

        const li = document.createElement("li");

        const taskText = document.createElement("span");
        taskText.textContent = task.text;

        if (task.completed) {
            taskText.classList.add("completed");
        }

        taskText.onclick = function() {
            toggleTask(index);
        };

        li.appendChild(taskText);

        // PRIORITY

        const priority = document.createElement("span");

        const taskPriority = task.priority || "Medium";

        priority.textContent = {
            High: "🔴 High",
            Medium: "🟡 Medium",
            Low: "🟢 Low"
        }[taskPriority] || "🟡 Medium";

        priority.classList.add("priority-label");
        priority.classList.add(
            "priority-" + taskPriority.toLowerCase()
        );

        li.appendChild(priority);

        // DUE DATE

        if (task.dueDate) {

            const dateText = document.createElement("small");

            dateText.textContent = "📅 Due: " + task.dueDate;

            li.appendChild(dateText);
        }

        // REMINDER TIME

        if (task.reminderTime) {

            const timeText = document.createElement("small");

            timeText.textContent =
                "⏰ Reminder: " + formatTime(task.reminderTime);

            li.appendChild(timeText);
        }

        // EDIT BUTTON

        const editBtn = document.createElement("button");

        editBtn.textContent = "Edit ✏️";

        editBtn.onclick = function() {
            openEditForm(index);
        };

        li.appendChild(editBtn);

        // DELETE BUTTON

        const deleteBtn = document.createElement("button");

        deleteBtn.textContent = "Delete";

        deleteBtn.onclick = function() {
            deleteTask(index);
        };

        li.appendChild(deleteBtn);

        taskList.appendChild(li);

    });
}

// OPEN EDIT FORM

function openEditForm(index) {

    const task = tasks[index];

    editingTaskIndex = index;

    document.getElementById("editTaskInput").value =
        task.text;

    document.getElementById("editTaskDate").value =
        task.dueDate || "";

    editTimePicker.setTime(task.reminderTime || "");

    document.getElementById("editTaskPriority").value =
        task.priority || "Medium";

    document.getElementById("editTaskForm").hidden = false;

    document.getElementById("editTaskForm").scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}

// CANCEL EDIT

document.getElementById("cancelEditBtn").addEventListener(
    "click",
    function() {

        editingTaskIndex = null;

        document.getElementById("editTaskForm").hidden = true;
    }
);

// SAVE EDIT

document.getElementById("saveEditBtn").addEventListener(
    "click",
    async function() {

        if (!isReady || editingTaskIndex === null) return;

        const task = tasks[editingTaskIndex];

        const updatedText =
            document.getElementById("editTaskInput").value.trim();

        const updatedDate =
            document.getElementById("editTaskDate").value;

        const updatedTime =
            editTimePicker.getTime();

        const updatedPriority =
            document.getElementById("editTaskPriority").value;

        if (updatedText === "") {
            alert("Task name cannot be empty!");
            return;
        }

        const saveButton = document.getElementById("saveEditBtn");

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {

            const updatedTask = {
                text: updatedText,
                dueDate: updatedDate,
                reminderTime: updatedTime,
                priority: updatedPriority
            };

            if (currentUser) {

                await updateDoc(
                    doc(getTaskCollection(), task.id),
                    updatedTask
                );
            }

            Object.assign(task, updatedTask);

            if (!currentUser) {

                localStorage.setItem(
                    "tasks",
                    JSON.stringify(tasks)
                );
            }

            editingTaskIndex = null;

            document.getElementById("editTaskForm").hidden = true;

            displayTasks();

            checkDueDateReminders();

            alert("Task updated successfully! 💗");

        } catch (error) {

            alert("Could not edit task: " + error.message);

        } finally {

            saveButton.disabled = false;
            saveButton.textContent = "Save Changes";
        }
    }
);

// SEARCH

document.getElementById("searchInput").addEventListener(
    "input",
    function() {

        searchText = this.value.trim().toLowerCase();

        displayTasks();
    }
);

// FILTER

window.filterTasks = function(filter) {

    currentFilter = filter;

    displayTasks();
};

// LOAD FIREBASE TASKS

async function loadCloudTasks() {

    const snapshot = await getDocs(getTaskCollection());

    tasks = snapshot.docs.map(function(document) {

        return {
            id: document.id,
            priority: "Medium",
            ...document.data()
        };
    });

    tasks.sort((a, b) => a.createdAt - b.createdAt);

    displayTasks();
}

// ADD TASK

async function addTask() {

    if (!isReady) {
        alert("Please wait, loading your tasks!");
        return;
    }

    const input = document.getElementById("taskInput");

    const taskText = input.value.trim();

    const taskDate = document.getElementById("taskDate").value;

    const taskTime = addTimePicker.getTime();

    const taskPriority =
        document.getElementById("taskPriority").value;

    if (taskText === "") {
        alert("Please enter a task!");
        return;
    }

    const newTask = {
        text: taskText,
        dueDate: taskDate,
        reminderTime: taskTime,
        priority: taskPriority,
        completed: false,
        createdAt: Date.now()
    };

    const addButton = document.getElementById("addTaskBtn");

    addButton.disabled = true;
    addButton.textContent = "Adding...";

    try {

        if (currentUser) {

            const result = await addDoc(
                getTaskCollection(),
                newTask
            );

            tasks.push({
                id: result.id,
                ...newTask
            });

        } else {

            tasks.push(newTask);

            localStorage.setItem(
                "tasks",
                JSON.stringify(tasks)
            );
        }

        input.value = "";
        document.getElementById("taskDate").value = "";
        addTimePicker.setTime("");
        document.getElementById("taskPriority").value = "Medium";

        searchText = "";
        currentFilter = "all";

        document.getElementById("searchInput").value = "";

        showMyTasksPage();

        checkDueDateReminders();

    } catch (error) {

        alert("Could not save task: " + error.message);

    } finally {

        addButton.disabled = false;
        addButton.textContent = "Add Task 💗";
    }
}

// ADD BUTTON

document.getElementById("addTaskBtn").addEventListener(
    "click",
    addTask
);

// COMPLETE TASK

async function toggleTask(index) {

    if (!isReady) return;

    const task = tasks[index];

    const newStatus = !task.completed;

    try {

        if (currentUser) {

            await updateDoc(
                doc(getTaskCollection(), task.id),
                { completed: newStatus }
            );
        }

        tasks[index].completed = newStatus;

        if (!currentUser) {

            localStorage.setItem(
                "tasks",
                JSON.stringify(tasks)
            );
        }

        displayTasks();

    } catch (error) {

        alert("Could not update task: " + error.message);
    }
}

// DELETE TASK

async function deleteTask(index) {

    if (!isReady) return;

    const task = tasks[index];

    try {

        if (currentUser) {

            await deleteDoc(
                doc(getTaskCollection(), task.id)
            );
        }

        tasks.splice(index, 1);

        if (!currentUser) {

            localStorage.setItem(
                "tasks",
                JSON.stringify(tasks)
            );
        }

        displayTasks();

    } catch (error) {

        alert("Could not delete task: " + error.message);
    }
}

// CLEAR ALL TASKS

document.getElementById("clearAllBtn").addEventListener(
    "click",
    async function() {

        if (!isReady) return;

        const confirmClear = confirm(
            "Are you sure you want to delete all tasks?"
        );

        if (!confirmClear) return;

        try {

            if (currentUser) {

                await Promise.all(
                    tasks.map(task =>
                        deleteDoc(
                            doc(getTaskCollection(), task.id)
                        )
                    )
                );
            }

            tasks = [];

            if (!currentUser) {

                localStorage.setItem(
                    "tasks",
                    JSON.stringify(tasks)
                );
            }

            displayTasks();

        } catch (error) {

            alert("Could not clear tasks: " + error.message);
        }
    }
);

// LOGOUT

document.getElementById("logoutBtn").addEventListener(
    "click",
    async function() {

        const confirmLogout = confirm(
            "Are you sure you want to logout?"
        );

        if (!confirmLogout) return;

        try {

            await signOut(auth);

            localStorage.removeItem("visitorName");

            alert("Logged out successfully! 💗");

            window.location.href = "index.html";

        } catch (error) {

            alert("Could not logout: " + error.message);
        }
    }
);

// CHECK LOGIN STATUS

onAuthStateChanged(auth, async function(user) {

    currentUser = user;

    const visitorName = user
        ? (user.displayName || user.email.split("@")[0])
        : (localStorage.getItem("visitorName") || "Guest");

    document.getElementById("personalGreeting").textContent =
        "Welcome, " + visitorName + "! 💗";

    try {

        if (currentUser) {

            await loadCloudTasks();

        } else {

            tasks = JSON.parse(
                localStorage.getItem("tasks")
            ) || [];

            displayTasks();
        }

        isReady = true;

        checkDueDateReminders();

    } catch (error) {

        alert("Could not load your tasks: " + error.message);
    }
});

// DARK MODE

const themeToggle = document.getElementById("themeToggle");

const savedTheme = localStorage.getItem("theme");

if (savedTheme === "dark") {
    document.body.classList.add("dark-mode");
    themeToggle.textContent = "☀️ Light Mode";
}

themeToggle.addEventListener("click", function() {

    document.body.classList.toggle("dark-mode");

    if (document.body.classList.contains("dark-mode")) {

        localStorage.setItem("theme", "dark");
        themeToggle.textContent = "☀️ Light Mode";

    } else {

        localStorage.setItem("theme", "light");
        themeToggle.textContent = "🌙 Dark Mode";
    }
});

// START ON ADD TASK PAGE

showAddTaskPage();
 