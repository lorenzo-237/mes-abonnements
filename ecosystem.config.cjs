module.exports = {
  apps: [
    {
      name: "mes-abonnements",
      script: "npm",
      args: "start",
      cwd: "/home/ubuntu/douxdev/mes-abonnements",
      instances: 1,
      exec_mode: "fork",
      max_restarts: 10,
      restart_delay: 5000,
      env: { NODE_ENV: "production" },
    },
  ],
};
