let userModel = require('../schemas/users');
let roleModel = require('../schemas/roles');
const ExcelJS = require('exceljs');
const crypto = require('crypto');
const { sendMail } = require('../utils/senMailHandler');

module.exports = {
    CreateAnUser: function (username, password,
        email, role, fullname, avatar, status, logincount) {
        return new userModel(
            {
                username: username,
                password: password,
                email: email,
                fullName: fullname,
                avatarUrl: avatar,
                status: status,
                role: role,
                loginCount: logincount
            }
        )
    },
    FindByUsername: async function (username) {
        return await userModel.findOne({
            username: username,
            isDeleted: false
        })
    }, 
    FindByEmail: async function (email) {
        return await userModel.findOne({
            email: email,
            isDeleted: false
        })
    },
    FindByToken: async function (token) {
        return await userModel.findOne({
            resetPasswordToken: token,
            isDeleted: false
        })
    },
    FailLogin: async function (user) {
        user.loginCount++;
        if (user.loginCount == 3) {
            user.loginCount = 0;
            user.lockTime = new Date(Date.now() + 60 * 60 * 1000)
        }
        await user.save()
    },
    SuccessLogin: async function (user) {
        user.loginCount = 0;
        await user.save()
    },
    GetAllUser: async function () {
        return await userModel
            .find({ isDeleted: false }).populate({
                path: 'role',
                select: 'name'
            })
    },
    FindById: async function (id) {
        try {
            let getUser = await userModel
                .findOne({ isDeleted: false, _id: id }).populate({
                    path: 'role',
                    select: 'name'
                })
            return getUser;
        } catch (error) {
            return false
        }
    },
    ImportUsers: async function (filePath) {
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(filePath);
        const worksheet = workbook.getWorksheet(1);
        
        let userRole = await roleModel.findOne({ name: /user/i });
        if (!userRole) {
            // fallback: create USER role if it doesn't exist
            userRole = new roleModel({ name: "USER", description: "Default customer role" });
            await userRole.save();
        }

        const results = [];
        const rows = [];
        worksheet.eachRow((row, rowNumber) => {
            if (rowNumber > 1) { // Skip header
                const username = row.getCell(1).text;
                const email = row.getCell(2).text;
                if (username && email) {
                    rows.push({ username, email });
                }
            }
        });

        for (const data of rows) {
            const password = crypto.randomBytes(8).toString('hex'); // 16 characters
            try {
                const newUser = new userModel({
                    username: data.username,
                    email: data.email,
                    password: password,
                    role: userRole ? userRole._id : null,
                    status: true
                });
                await newUser.save();
                
                // Send email
                await sendMail(data.email, `Chào ${data.username}, tài khoản của bạn đã được tạo. Mật khẩu là: <b>${password}</b>`, "Thông tin tài khoản mới");
                
                results.push({ username: data.username, status: "Success" });
            } catch (error) {
                results.push({ username: data.username, status: "Error", message: error.message });
            }
        }
        return results;
    }
}