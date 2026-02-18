# 🌐 VPS DEPLOYMENT GUIDE - FIDELITY TALENT PLATFORM

## 🚀 DEPLOY TO VPS FOR TEAM ACCESS

### **QUICK VPS SETUP (15 MINUTES)**

## 📋 STEP-BY-STEP DEPLOYMENT

### **STEP 1: GET A VPS (5 MINUTES)**

#### **RECOMMENDED PROVIDERS:**
- **DigitalOcean:** $10/month droplet (2GB RAM)
- **Linode:** $10/month nanode
- **Vultr:** $12/month instance
- **AWS:** t2.micro (free tier available)

#### **REQUIREMENTS:**
- **OS:** Ubuntu 20.04+ or CentOS 8+
- **RAM:** 2GB minimum (4GB recommended)
- **Storage:** 25GB minimum
- **CPU:** 1 core minimum

### **STEP 2: INITIAL SERVER SETUP (5 MINUTES)**

```bash
# Connect to your VPS
ssh root@your-server-ip

# Update system
apt update && apt upgrade -y

# Install Node.js 18+
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
apt install -y nodejs

# Install PM2 for process management
npm install -g pm2

# Install nginx
apt install -y nginx

# Install certbot for SSL
apt install -y certbot python3-certbot-nginx
```

### **STEP 3: UPLOAD YOUR APPLICATION (3 MINUTES)**

#### **OPTION A: Direct Upload**
```bash
# Create app directory
mkdir -p /var/www/fidelity-talent
cd /var/www/fidelity-talent

# Upload all your files here
# - server.js
# - package.json  
# - public/ directory
# - README.md
# - etc.
```

#### **OPTION B: Git Clone (if using repository)**
```bash
cd /var/www
git clone your-repository-url fidelity-talent
cd fidelity-talent
```

### **STEP 4: INSTALL AND START (2 MINUTES)**

```bash
# Install dependencies
cd /var/www/fidelity-talent
npm install

# Start with PM2
pm2 start server.js --name "fidelity-talent"

# Save PM2 configuration
pm2 save
pm2 startup

# Test that it's running
pm2 status
```

### **STEP 5: NGINX CONFIGURATION (3 MINUTES)**

Create nginx configuration:
```bash
nano /etc/nginx/sites-available/fidelity-talent
```

Add this configuration:
```nginx
server {
    listen 80;
    server_name your-domain.com;  # Replace with your domain or IP

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable the site:
```bash
# Link configuration
ln -s /etc/nginx/sites-available/fidelity-talent /etc/nginx/sites-enabled/

# Test nginx configuration
nginx -t

# Restart nginx
systemctl restart nginx
```

### **STEP 6: SSL CERTIFICATE (OPTIONAL - 2 MINUTES)**

```bash
# Get SSL certificate (replace your-domain.com)
certbot --nginx -d your-domain.com

# Verify auto-renewal
certbot renew --dry-run
```

## 🔒 SECURITY HARDENING

### **FIREWALL SETUP:**
```bash
# Install UFW
apt install -y ufw

# Allow SSH, HTTP, HTTPS
ufw allow ssh
ufw allow http  
ufw allow https

# Enable firewall
ufw enable
```

### **SECURE THE DATABASE:**
```bash
# Set proper file permissions
cd /var/www/fidelity-talent
chmod 600 fidelity_talent.db
chown www-data:www-data fidelity_talent.db
```

### **ENVIRONMENT VARIABLES:**
```bash
# Create environment file
nano /var/www/fidelity-talent/.env
```

Add:
```bash
NODE_ENV=production
PORT=3000
SESSION_SECRET=your-super-secret-key-change-this
```

## 📊 MONITORING & MAINTENANCE

### **PM2 MONITORING:**
```bash
# View logs
pm2 logs fidelity-talent

# Monitor resources
pm2 monit

# Restart application
pm2 restart fidelity-talent
```

### **NGINX LOGS:**
```bash
# Access logs
tail -f /var/log/nginx/access.log

# Error logs
tail -f /var/log/nginx/error.log
```

### **DATABASE BACKUPS:**
```bash
# Create backup script
nano /root/backup-fidelity.sh
```

Add:
```bash
#!/bin/bash
DATE=$(date +%Y%m%d_%H%M%S)
cp /var/www/fidelity-talent/fidelity_talent.db /root/backups/fidelity_$DATE.db
find /root/backups -name "fidelity_*.db" -mtime +7 -delete
```

Make executable and add to cron:
```bash
chmod +x /root/backup-fidelity.sh
mkdir -p /root/backups

# Add to cron (daily backup at 2 AM)
crontab -e
# Add: 0 2 * * * /root/backup-fidelity.sh
```

## 🌍 DOMAIN SETUP (OPTIONAL)

### **POINT DOMAIN TO SERVER:**
1. **Go to your domain registrar**
2. **Add A record:** `your-domain.com` → `your-server-ip`
3. **Add CNAME:** `www` → `your-domain.com`
4. **Wait for DNS propagation** (up to 24 hours)

### **UPDATE NGINX:**
Replace `your-domain.com` in nginx config with actual domain.

## 🔧 TROUBLESHOOTING

### **APPLICATION NOT STARTING:**
```bash
# Check PM2 logs
pm2 logs fidelity-talent

# Check if port is in use
netstat -tulpn | grep 3000

# Restart everything
pm2 restart fidelity-talent
systemctl restart nginx
```

### **DATABASE ISSUES:**
```bash
# Check file permissions
ls -la fidelity_talent.db

# Fix permissions
chown www-data:www-data fidelity_talent.db
chmod 644 fidelity_talent.db
```

### **NGINX ISSUES:**
```bash
# Test configuration
nginx -t

# Check status
systemctl status nginx

# View error logs
tail -f /var/log/nginx/error.log
```

## 💰 COST BREAKDOWN

### **MONTHLY COSTS:**
- **VPS (2GB):** $10-12/month
- **Domain:** ~$1/month (if yearly)
- **SSL:** Free (Let's Encrypt)
- **Total:** ~$11-13/month

### **ONE-TIME SETUP:**
- **Domain registration:** $10-15/year
- **Setup time:** ~30 minutes
- **Maintenance:** ~10 minutes/month

## 🚀 POST-DEPLOYMENT CHECKLIST

### **IMMEDIATELY AFTER DEPLOYMENT:**
1. ✅ **Test login:** Go to http://your-domain.com/login
2. ✅ **Change admin password:** Login and create new admin user
3. ✅ **Create team accounts:** Add your team members
4. ✅ **Test functionality:** Add a test target
5. ✅ **Setup backups:** Configure daily database backups
6. ✅ **Monitor logs:** Check PM2 and nginx logs

### **SHARE WITH TEAM:**
- **Login URL:** `https://your-domain.com/login`
- **Username/password** for each team member
- **Instructions** on how to use the platform

## 🎯 SUCCESS METRICS

### **PERFORMANCE EXPECTATIONS:**
- **Page load time:** <2 seconds
- **Concurrent users:** 10-20 (with 2GB VPS)
- **Database size:** Handles 10,000+ targets easily
- **Uptime:** 99.9% with PM2 auto-restart

---

**🏎️ PROFESSIONAL DEPLOYMENT COMPLETE!**

**Your team now has secure, collaborative access to the creator recruitment platform from anywhere in the world!**

**Next: Start adding verified targets and launching Wayne recruitment campaigns!**